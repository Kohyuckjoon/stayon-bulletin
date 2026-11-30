// 설교 쇼츠 자동 추천(2026-11-29): 유튜브 링크(영상 ID)만 받으면 서버가 유튜브 자막을 직접 가져오고,
// Claude가 쇼츠로 쓸 구간 최대 10개와 제목·핵심 단어를 골라 돌려줌. 자막을 못 가져오면 교회가 붙여넣은 스크립트로.
// 저장하지 않음 — 화면에서 교회가 고른 것만 쇼츠 편집 화면에 채워짐.
import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import Anthropic from "@anthropic-ai/sdk";
import {execFile} from "child_process";
import {promisify} from "util";
import * as fs from "fs";

const run = promisify(execFile);
const YTDLP = "/tmp/yt-dlp";
const YTDLP_URL =
  "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux";

/**
 * yt-dlp 실행 파일을 /tmp에 받아 둠(서버가 켜질 때 한 번).
 * @return {Promise<void>}
 */
async function ensureYtDlp(): Promise<void> {
  if (fs.existsSync(YTDLP)) return;
  const r = await fetch(YTDLP_URL);
  if (!r.ok) throw new Error(`yt-dlp ${r.status}`);
  fs.writeFileSync(YTDLP, Buffer.from(await r.arrayBuffer()));
  fs.chmodSync(YTDLP, 0o755);
}

type Json3 = {events?: {tStartMs?: number; segs?: {utf8?: string}[]}[]};

/**
 * 유튜브 한국어 자막(직접 올린 자막 우선, 없으면 자동 자막) → "[초] 글" 줄.
 * 자동 자막은 조각이 잘아서 4초쯤씩 묶음.
 * @param {string} id 유튜브 영상 ID
 * @return {Promise<string[]>} 줄 목록(못 가져오면 빈 배열)
 */
async function fetchTranscript(id: string): Promise<string[]> {
  await ensureYtDlp();
  const dir = fs.mkdtempSync("/tmp/subs-");
  try {
    await run(YTDLP, ["--skip-download", "--write-subs", "--write-auto-subs",
      "--sub-langs", "ko,ko-orig,ko.*", "--sub-format", "json3",
      "--no-warnings", "-o", `${dir}/s`,
      `https://www.youtube.com/watch?v=${id}`],
    {timeout: 90000, maxBuffer: 16 * 1024 * 1024});
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json3"));
    // 직접 올린 자막(s.ko.json3)이 있으면 그걸, 없으면 자동 자막
    files.sort((a, b) => a.length - b.length);
    if (!files.length) return [];
    const raw = fs.readFileSync(`${dir}/${files[0]}`, "utf8");
    const j = JSON.parse(raw) as Json3;
    const lines: string[] = [];
    let t0 = -1;
    let buf = "";
    for (const ev of j.events || []) {
      const txt = (ev.segs || []).map((s) => s.utf8 || "").join("")
        .replace(/\s+/g, " ").trim();
      if (!txt) continue;
      const t = Math.floor((ev.tStartMs || 0) / 1000);
      if (t0 < 0) t0 = t;
      buf = buf ? `${buf} ${txt}` : txt;
      if (t - t0 >= 4 || buf.length > 60) {
        lines.push(`[${t0}] ${buf}`);
        t0 = -1;
        buf = "";
      }
    }
    if (buf) lines.push(`[${t0}] ${buf}`);
    return lines;
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
}

const MODEL = "claude-opus-5-5";
const DAILY_LIMIT = 10; // 교회(계정) 하나당 하루 추천 횟수 — API 비용 상한
const MAX_CHARS = 150000; // 설교 2시간 분량 자막도 들어가는 크기

/** 교회에게 그대로 보여줄 안내 문구가 담긴 오류 */
class UserError extends Error {}

const int = {type: "integer"} as const;
const str = {type: "string"} as const;
const SCHEMA = {
  type: "object",
  properties: {
    hooks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          start: int, end: int, title1: str, title2: str,
          hookLine: str, keyword: str, keyLabel: str, reason: str,
        },
        required: ["start", "end", "title1", "title2",
          "hookLine", "keyword", "keyLabel", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["hooks"],
  additionalProperties: false,
};

/* eslint-disable max-len */
const SYSTEM = `당신은 한국 교회 설교 영상에서 유튜브 쇼츠로 잘라 쓸 구간을 고르는 편집자입니다.
입력은 유튜브 자막(스크립트)이고 각 줄은 "[초] 글" 형식입니다. 자동 자막이라 맞춤법·띄어쓰기가 틀릴 수 있습니다.

좋은 구간의 조건:
- 첫 문장(처음 3초)이 바로 귀를 잡는다: 질문, 공감되는 상황, 반전, 강한 한 문장.
- 앞뒤 맥락 없이 그 구간만 들어도 이해되고, 하나의 메시지로 끝맺는다.
- 신앙이 없는 사람도 공감할 수 있는 삶의 이야기·예화·핵심 메시지면 더 좋다.
- 광고·광고 안내·헌금·기도 순서·찬양 가사·인사말은 고르지 않는다.
- 길이는 20~60초. 서로 겹치지 않게 최대 10개(설교가 짧거나 좋은 구간이 적으면 더 적게), 가장 좋은 것부터.

각 항목:
- start: 구간 첫 줄의 [초] 값 그대로. end: 마지막 줄 다음 줄의 [초] 값(마지막 줄이면 마지막 줄 값 + 4). end - start는 20~60.
- title1 / title2: 화면 위에 두 줄로 크게 나올 궁금증 제목. 각 14자 이내, 설교 내용과 어긋나지 않게, 낚시성 과장 금지. 예) "믿음 좋은 사람한테" / "꼭 생기는 일"
- hookLine: 구간 첫 문장(자막 글을 자연스럽게 다듬어서).
- keyword: 구간에서 실제로 말한 핵심 단어 하나(6자 이내). keyLabel: 그 단어 위에 작게 붙일 말(12자 이내, 예: "성경에서 말하는 진짜").
- reason: 이 구간을 고른 이유 한 문장.`;
/* eslint-enable max-len */

/* eslint-disable max-len */
/**
 * Claude로 훅 구간 추천.
 * @param {string} transcript "[초] 글" 줄 모음
 * @param {string} title 설교 제목(없으면 빈 문자열)
 * @return {Promise<unknown>} {hooks: [...]}
 */
async function suggest(transcript: string, title: string): Promise<unknown> {
  const client = new Anthropic({apiKey: process.env.ANTHROPIC_API_KEY});
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "medium",
      format: {type: "json_schema", schema: SCHEMA},
    },
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `${title ? `설교 제목: ${title}\n\n` : ""}<transcript>\n${transcript}\n</transcript>\n\n쇼츠로 쓸 구간을 골라 주세요.`,
    }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") {
    throw new UserError("이 설교는 자동으로 고르지 못했어요. 구간을 직접 골라 주세요.");
  }
  if (msg.stop_reason === "max_tokens") {
    throw new UserError("결과가 너무 길어 끊겼어요. 다시 한 번 눌러 주세요.");
  }
  const text = msg.content.map((b) => b.type === "text" ? b.text : "").join("");
  return JSON.parse(text);
}
/* eslint-enable max-len */

/**
 * 교회 하나당 하루 횟수 제한(한국 날짜 기준). 남았으면 1회 차감.
 * @param {string} uid 교회 계정
 * @return {Promise<boolean>} 가능 여부
 */
async function takeQuota(uid: string): Promise<boolean> {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const today = kst.toISOString().slice(0, 10);
  const db = admin.firestore();
  const ref = db.collection("shortsHookUsage").doc(uid);
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() || {};
    const count = d.date === today ? Number(d.count) || 0 : 0;
    if (count >= DAILY_LIMIT) return false;
    tx.set(ref, {
      date: today,
      count: count + 1,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return true;
  });
}

// POST { videoId: "유튜브 ID", title?: "설교 제목" } — 서버가 자막을 직접 가져옴
//   또는 { transcript: "[0] 글\n[4] 글...", title? } — 자막을 못 가져왔을 때 교회가 붙여넣은 스크립트
// 돌려줌: { result: {hooks}, lines: ["[초] 글", ...] } (lines로 화면에서 자막을 채움)
// 헤더 Authorization: Bearer <Firebase ID 토큰>
/* eslint-disable max-len */
export const suggestShortsHooks = functions.https.onRequest(
  {
    region: "asia-northeast3",
    secrets: ["ANTHROPIC_API_KEY"],
    cors: true,
    timeoutSeconds: 300,
    memory: "512MiB",
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({error: "POST만 받아요."});
      return;
    }
    try {
      const auth = String(req.headers.authorization || "");
      const token = auth.replace(/^Bearer\s+/i, "");
      if (!token) {
        res.status(401).json({error: "로그인이 필요합니다."});
        return;
      }
      const {uid} = await admin.auth().verifyIdToken(token);
      const videoId = String(req.body?.videoId || "");
      const pasted = String(req.body?.transcript || "").trim();
      const title = String(req.body?.title || "").slice(0, 200);
      if (!pasted && !/^[\w-]{11}$/.test(videoId)) {
        throw new UserError("유튜브 링크를 확인해 주세요.");
      }
      let lines: string[] = [];
      if (pasted) {
        lines = pasted.split("\n").filter((l) => /^\[\d+\]/.test(l));
      } else {
        try {
          lines = await fetchTranscript(videoId);
        } catch (e) {
          functions.logger.warn("fetchTranscript failed", e);
        }
        if (lines.length < 10) {
          res.status(422).json({error: "NO_TRANSCRIPT"});
          return;
        }
      }
      if (lines.length < 10) {
        throw new UserError("스크립트를 읽지 못했어요. 유튜브 [스크립트 표시] 내용을 시간까지 통째로 붙여넣어 주세요.");
      }
      if (lines.join("\n").length > MAX_CHARS) {
        throw new UserError("설교 영상이 너무 길어요. 설교 부분만 스크립트로 붙여넣어 주세요.");
      }
      if (!(await takeQuota(uid))) {
        throw new UserError(`쇼츠 자동 만들기는 하루 ${DAILY_LIMIT}번까지 할 수 있어요. 내일 다시 해 주세요.`);
      }
      res.json({result: await suggest(lines.join("\n"), title), lines});
    } catch (e) {
      if (e instanceof UserError) {
        res.status(400).json({error: e.message});
        return;
      }
      functions.logger.error("suggestShortsHooks failed", e);
      res.status(500).json({error: "구간을 고르지 못했어요. 잠시 후 다시 해 주세요."});
    }
  },
);
/* eslint-enable max-len */
