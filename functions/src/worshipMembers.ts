/* eslint-disable max-len */
// /super > 콘티온 가입자(2026-12-18)
// 콘티온(앱·웹)은 가입할 때 로그인 계정만 만들고 주보 회원 정보(users)는 만들지 않아서 /super 회원 목록에 안 나옴.
// 이 기능은 로그인 계정 전체를 훑어서 운영자에게만 돌려줌.
//  - 주보 회원 정보(users)가 없는 계정 + 콘티온 기록(worship_users)이 있는 계정
//  - 콘티온 기록이 있으면 들어간 팀 이름도 같이 알려 줌
// (2026-12-21) 가입 방법 · 연결된 로그인 방법(통합 회원) · 교회 이름 · 담임목사 · 팀(팀장/팀원·파트·들어온 날) ·
//   팀 활동량(콘티·악보 수, 마지막 콘티) · 앱 알림 여부 · 가입 미완료 · 주보 요금제를 같이 돌려줌
// 읽기만 함 — 아무것도 지우거나 고치지 않음
import {onCall, HttpsError} from "firebase-functions/v2/https";
import * as admin from "firebase-admin";
import {randomBytes} from "crypto";

const REGION = "asia-northeast3";
// firestore.rules의 isOperator()와 같은 목록
const OPERATORS = ["akhj123akhjk@gmail.com", "stayon.platform@gmail.com"];

const iso = (v: unknown): string => {
  const t = v as {toDate?: () => Date} | null | undefined;
  return t && typeof t.toDate === "function" ? t.toDate().toISOString() : "";
};
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// 주보 요금제 이름(AdminJuboManagement의 STATUS_STYLE과 같은 이름)
const PLAN: Record<string, string> = {active: "무료체험", basic: "베이직", standard: "스탠다드", pro: "프로", allinone: "관리형"};
const planLabel = (status: string, variant: string) => {
  if (status === "allinone" && (variant === "lite" || variant === "max")) return variant === "lite" ? "관리형 라이트" : "관리형 맥스";
  return PLAN[status] || "무료체험";
};

export const worshipMembers = onCall({region: REGION, timeoutSeconds: 120, memory: "512MiB"}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 볼 수 있어요.");

  const db = admin.firestore();

  // 주보 회원: 요금제 · 교회 이름만
  const bulletin = new Map<string, {plan: string; church: string}>();
  (await db.collection("users").select("status", "managedVariant", "churchName").get()).docs.forEach((d) => {
    const x = d.data();
    bulletin.set(d.id, {plan: planLabel(str(x.status), str(x.managedVariant)), church: str(x.churchName)});
  });

  // (2026-12-22) 남은 포인트 = 앱 서버(stayon_worship/functions/points.js)와 같은 계산(읽기만):
  //   points(기본) + signupPoints(가입 포인트, 기한 signupExpiresAt 지나면 0) + monthlyPoints(이번 달 무료, pointsMonth가 이번 달일 때만)
  //   한 번도 안 받았으면(세 칸 다 없음) null
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const today = kst.toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const livePoints = (d: FirebaseFirestore.DocumentData | undefined): number | null => {
    if (!d || (typeof d.points !== "number" && typeof d.signupPoints !== "number" && typeof d.monthlyPoints !== "number")) return null;
    const base = typeof d.points === "number" ? Math.floor(d.points) : 0;
    let signup = typeof d.signupPoints === "number" ? Math.floor(d.signupPoints) : 0;
    if (signup < 0 || (typeof d.signupExpiresAt === "string" && today > d.signupExpiresAt)) signup = 0;
    const monthly = d.pointsMonth === month && typeof d.monthlyPoints === "number" && d.monthlyPoints > 0 ? Math.floor(d.monthlyPoints) : 0;
    return base + signup + monthly;
  };

  // 콘티온 기록
  type W = {
    nickname: string; teamIds: string[]; signupMethod: string; termsAt: string; church: string; pastor: string; dept: string;
    churchSkipped: boolean; kakaoId: string; kakaoName: string; app: boolean;
    points: number | null; // (2026-12-22) 개인 포인트(worship_users.points) — 아직 안 받았으면 null
  };
  const worship = new Map<string, W>();
  (await db.collection("worship_users").select(
    "nickname", "teamId", "teamIds", "signupMethod", "termsAgreedAt", "churchName", "seniorPastorName", "department",
    "churchAskSkipped", "kakaoId", "kakaoNickname", "fcmTokens", "points", "signupPoints", "signupExpiresAt", "monthlyPoints", "pointsMonth",
  ).get()).docs.forEach((d) => {
    const x = d.data();
    const tokens = x.fcmTokens;
    worship.set(d.id, {
      nickname: str(x.nickname),
      teamIds: Array.from(new Set([...((x.teamIds || []) as string[]), ...(x.teamId ? [String(x.teamId)] : [])])),
      signupMethod: str(x.signupMethod),
      termsAt: iso(x.termsAgreedAt),
      church: str(x.churchName),
      pastor: str(x.seniorPastorName),
      dept: str(x.department),
      churchSkipped: x.churchAskSkipped === true,
      kakaoId: x.kakaoId ? String(x.kakaoId) : "",
      kakaoName: str(x.kakaoNickname),
      app: Array.isArray(tokens) ? tokens.length > 0 : !!(tokens && typeof tokens === "object" && Object.keys(tokens).length),
      points: livePoints(x),
    });
  });

  // 팀: 팀원 · 활동량(개수만 셈)
  const teamDocs = (await db.collection("worship_teams").select("name", "church", "leaderUid", "inviteCode", "createdAt").get()).docs;
  const teams = await Promise.all(teamDocs.map(async (d) => {
    const x = d.data();
    // (2026-12-22) 팀 포인트: worship_teams/{팀}/meta/points.points (앱·서버가 쓰는 자리, 읽기만)
    const [ms, sl, sh, last, pt] = await Promise.all([
      d.ref.collection("members").get(),
      d.ref.collection("setlists").count().get().catch(() => null),
      d.ref.collection("sheets").count().get().catch(() => null),
      d.ref.collection("setlists").orderBy("when", "desc").limit(1).select("when").get().catch(() => null),
      d.ref.collection("meta").doc("points").get().catch(() => null),
    ]);
    const members = ms.docs.map((m) => {
      const y = m.data();
      return {uid: m.id, name: str(y.name), part: str(y.part), leader: y.leader === true || m.id === x.leaderUid, joinedAt: iso(y.joinedAt)};
    }).sort((a, b) => Number(b.leader) - Number(a.leader) || a.joinedAt.localeCompare(b.joinedAt));
    return {
      id: d.id,
      name: str(x.name) || "이름 없는 팀",
      church: str(x.church),
      leaderUid: str(x.leaderUid),
      leaderName: members.find((m) => m.uid === x.leaderUid)?.name || "",
      code: str(x.inviteCode),
      createdAt: iso(x.createdAt),
      members,
      setlists: sl ? sl.data().count : null,
      sheets: sh ? sh.data().count : null,
      lastSetlist: last && !last.empty ? iso(last.docs[0].get("when")) : "",
      points: pt?.exists ? livePoints(pt.data()) : null,
    };
  }));
  teams.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  // uid → 들어간 팀(팀원 목록 기준)
  const myTeams = new Map<string, Array<{id: string; name: string; church: string; leader: boolean; part: string; joinedAt: string; points: number | null}>>();
  teams.forEach((t) => t.members.forEach((m) => {
    const list = myTeams.get(m.uid) || [];
    list.push({id: t.id, name: t.name, church: t.church, leader: m.uid === t.leaderUid, part: m.part, joinedAt: m.joinedAt, points: t.points});
    myTeams.set(m.uid, list);
  }));

  const rows: Array<Record<string, unknown>> = [];
  let total = 0;
  let pageToken: string | undefined;
  do {
    const res = await admin.auth().listUsers(1000, pageToken);
    res.users.forEach((u) => {
      total++;
      const b = bulletin.get(u.uid);
      const w = worship.get(u.uid);
      const tlist = myTeams.get(u.uid) || [];
      if (b && !w && !tlist.length) return; // 주보·홈페이지만 쓰는 회원은 기존 회원 목록에 있음

      // 연결된 로그인 방법
      const providers = u.providerData.map((p) => p.providerId);
      const methods: string[] = [];
      if (providers.includes("password")) methods.push("email");
      if (providers.includes("google.com")) methods.push("google");
      if (providers.includes("apple.com")) methods.push("apple");
      if (u.uid.startsWith("kakao:") || w?.kakaoId) methods.push("kakao");
      // 가입 방법: 앱이 적은 값 → 없으면 계정 모양으로 추측
      const signup = w?.signupMethod || (u.uid.startsWith("kakao:") ? "kakao" : providers.includes("password") ? "email" : providers.includes("google.com") ? "google" : providers.includes("apple.com") ? "apple" : "");
      const social = !providers.includes("password") && (u.uid.startsWith("kakao:") || providers.includes("google.com") || providers.includes("apple.com"));
      // 교회 이름: 가입 때 적은 것 → 없으면 팀 교회 → 주보 회원 교회
      const teamChurch = tlist.find((t) => t.church)?.church || "";
      const church = w?.church || teamChurch || b?.church || "";
      const churchFrom = w?.church ? "user" : teamChurch ? "team" : b?.church ? "bulletin" : "";

      rows.push({
        uid: u.uid,
        email: String(u.email || "").toLowerCase(),
        name: w?.nickname || u.displayName || "",
        kakaoName: w?.kakaoName || "",
        createdAt: u.metadata.creationTime || "",
        lastSignIn: u.metadata.lastSignInTime || "",
        disabled: u.disabled,
        bulletin: !!b,
        bulletinPlan: b?.plan || "",
        worship: !!w,
        signup,
        methods,
        church,
        churchFrom,
        pastor: w?.pastor || "",
        dept: w?.dept || "",
        churchSkipped: !!w?.churchSkipped,
        termsAt: w?.termsAt || "",
        incomplete: !b && social && !w?.termsAt,
        app: !!w?.app,
        points: w ? w.points : null,
        teams: tlist,
      });
    });
    pageToken = res.pageToken;
  } while (pageToken);

  rows.sort((a, b) => Date.parse(String(b.createdAt)) - Date.parse(String(a.createdAt)));
  return {total, rows, teams};
});

// /super > 콘티온 가입자 > 팀: 팀 이름 바꾸기(2026-12-21, 운영자만)
// 팀 이름은 두 군데에 있음: worship_teams/{팀}.name(앱·웹이 열 때마다 읽음) · worship_invites/{초대코드}.teamName(초대 코드 넣을 때 보이는 이름)
// 두 곳만 고침 — 콘티·악보·팀원 등 다른 건 안 건드림 (2026-12-21 교회 이름도 같은 두 곳: worship_teams.church · worship_invites.church)
export const worshipTeamRename = onCall({region: REGION}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 바꿀 수 있어요.");
  const teamId = String(req.data?.teamId || "");
  // (2026-12-21) 교회 이름도 바꿀 수 있게: field = "name"(팀 이름, 기본) | "church"(팀 교회 이름)
  const field = req.data?.field === "church" ? "church" : "name";
  const value = String(req.data?.[field] ?? req.data?.value ?? "").replace(/\s+/g, " ").trim();
  const what = field === "church" ? "교회 이름" : "팀 이름";
  if (!teamId) throw new HttpsError("invalid-argument", "팀을 찾을 수 없어요.");
  if (!value || value.length > 30) throw new HttpsError("invalid-argument", `${what}은 1~30자로 써 주세요.`);

  const db = admin.firestore();
  const ref = db.collection("worship_teams").doc(teamId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "팀을 찾을 수 없어요.");
  const code = String(snap.get("inviteCode") || "");
  const batch = db.batch();
  batch.update(ref, {[field]: value});
  if (code) {
    const inv = db.collection("worship_invites").doc(code);
    const invSnap = await inv.get();
    // 초대 코드 문서: 팀 이름은 teamName, 교회는 church 칸
    if (invSnap.exists && invSnap.get("teamId") === teamId) batch.update(inv, field === "church" ? {church: value} : {teamName: value});
  }
  await batch.commit();
  return {field, value, name: field === "name" ? value : undefined};
});

// /super > 콘티온 가입자: 임시 비밀번호로 바꾸기(2026-12-21, 운영자만)
// 이메일·비밀번호(스테이온 아이디)로 가입한 계정만. 카카오·구글·Apple만 있는 계정은 안 됨
// 임시 비밀번호는 서버가 만들어 운영자에게 한 번만 돌려줌(어디에도 저장 안 함). 바꾼 시각만 기록
const TEMP_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"; // 헷갈리는 0/O, 1/l/I 뺌
const tempPassword = () => Array.from(randomBytes(10), (b) => TEMP_CHARS[b % TEMP_CHARS.length]).join("");

export const worshipSetTempPassword = onCall({region: REGION}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 할 수 있어요.");
  const uid = String(req.data?.uid || "");
  if (!uid) throw new HttpsError("invalid-argument", "계정을 찾을 수 없어요.");

  const user = await admin.auth().getUser(uid).catch(() => null);
  if (!user) throw new HttpsError("not-found", "계정을 찾을 수 없어요.");
  if (!user.providerData.some((p) => p.providerId === "password")) {
    throw new HttpsError("failed-precondition", "스테이온 아이디(이메일·비밀번호)로 가입한 계정만 바꿀 수 있어요.");
  }
  if (OPERATORS.includes(String(user.email || "").toLowerCase())) {
    throw new HttpsError("failed-precondition", "운영자 계정은 여기서 바꿀 수 없어요.");
  }
  const password = tempPassword();
  await admin.auth().updateUser(uid, {password});
  // 콘티온 기록이 있는 사람만 시각을 남김(없으면 새로 만들지 않음 — 만들면 콘티온 사용자로 잘못 보임)
  await admin.firestore().collection("worship_users").doc(uid)
    .update({tempPasswordAt: admin.firestore.FieldValue.serverTimestamp()}).catch(() => null);
  return {password};
});

// /super > 콘티온 가입자 > 팀별: 팀 삭제(2026-12-21, 운영자만)
// 앱의 팀 삭제(stayon_worship lib/core/cloud.dart deleteTeam)와 같은 범위를 지움:
//  - worship_teams/{팀} 아래 전부(콘티·필기·악보·알림·함께 넘기기·게시판·팀원 등) + 팀 문서
//  - 초대 코드(worship_invites/{코드}) · 팀 악보 사진(Storage worship_teams/{팀}/)
//  - 팀원마다 worship_users의 teamIds에서 빼고, 지금 팀(teamId)·시작 화면(start)이 이 팀이면 지움 → 앱이 다른 팀/개인용으로 열림
// 되돌릴 수 없음 — 화면에서 "정말 삭제할까요?" 확인 후에만 부름
export const worshipTeamDelete = onCall({region: REGION, timeoutSeconds: 300, memory: "512MiB"}, async (req) => {
  const myEmail = String(req.auth?.token?.email || "").toLowerCase();
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  if (!OPERATORS.includes(myEmail)) throw new HttpsError("permission-denied", "운영자만 지울 수 있어요.");
  const teamId = String(req.data?.teamId || "");
  if (!teamId) throw new HttpsError("invalid-argument", "팀을 찾을 수 없어요.");

  const db = admin.firestore();
  const ref = db.collection("worship_teams").doc(teamId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "이미 지워진 팀이에요.");
  const code = String(snap.get("inviteCode") || "");
  const memberIds = (await ref.collection("members").select().get()).docs.map((d) => d.id);

  // 1) 팀 아래 전부 + 팀 문서
  await db.recursiveDelete(ref);
  // 2) 초대 코드(이 팀 것일 때만)
  if (code) {
    const inv = db.collection("worship_invites").doc(code);
    const invSnap = await inv.get();
    if (invSnap.exists && invSnap.get("teamId") === teamId) await inv.delete();
  }
  // 3) 팀 악보 사진
  await admin.storage().bucket().deleteFiles({prefix: `worship_teams/${teamId}/`}).catch((e) => console.warn("[팀 삭제] 사진 지우기 실패:", e?.message));
  // 4) 팀원들 기록에서 이 팀 빼기(문서가 있는 사람만)
  const FV = admin.firestore.FieldValue;
  await Promise.all(memberIds.map(async (uid) => {
    const u = db.collection("worship_users").doc(uid);
    const us = await u.get();
    if (!us.exists) return;
    const d = us.data() || {};
    await u.update({
      teamIds: FV.arrayRemove(teamId),
      ...(d.teamId === teamId ? {teamId: FV.delete()} : {}),
      ...(d.start === `team:${teamId}` ? {start: FV.delete()} : {}),
    }).catch((e) => console.warn("[팀 삭제] 팀원 정리 실패:", uid, e?.message));
  }));
  console.log(`[팀 삭제] 운영자가 지움: ${teamId} (팀원 ${memberIds.length}명)`);
  return {members: memberIds.length};
});
