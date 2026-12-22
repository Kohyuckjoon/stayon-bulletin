// 교회 홈페이지(페이지 전환형)가 화면에 보여줄 내용을 한 번에 모아주는 로더.
// 원칙: 모바일 주보(bulletins)에 들어 있는 데이터를 먼저 쓰고, 주보에 없는 항목만 홈페이지
// 빌더(churchSites) 입력값으로 채운다. 주보에서 한 번 고치면 홈페이지에도 자동으로 반영되게 하기 위함.
// 주보 쪽 데이터는 읽기만 하고 절대 쓰지 않는다(QR·주보 화면에 영향 없음).
// 서버(functions/src/churchSiteSeo.ts)도 같은 규칙으로 검색봇용 페이지를 만든다 — 한쪽을 바꾸면 같이 바꿀 것.
import { collection, doc, getDoc, getDocs, query, where, orderBy, limit } from "firebase/firestore";
import { db } from "../firebase";
import { ChurchSite, extractYoutubeId } from "./churchSite";
import { fetchPastoralColumns, PastoralColumn } from "./pastoralColumns";
import { hasTierOrAbove } from "./subscriptionTier";
import { fetchPlanTier } from "./planGate";
import { resolveDenomination, Denomination } from "./denominations";

// 사역자 가리기(2026-12-06): hidden이면 빼고, showFrom("YYYY-MM-DD")이 있으면 그날(한국 시간)부터 보임
const ministerShown = (m: any) => !m?.hidden || (/^\d{4}-\d{2}-\d{2}$/.test(String(m?.showFrom || "")) && new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10) >= String(m.showFrom));

export interface Person { role: string; name: string; desc?: string; photoUrl?: string; department?: string }
export interface WorshipItem { group: string; title: string; time: string; place?: string; note?: string }
// fileUrl: 종이 주보 분석으로 넣은 설교면 그 주보 파일 주소(누르면 파일이 열림)
export interface BulletinSummary { id: string; date: string; title: string; scripture: string; preacher: string; status: string; fileUrl?: string }
export interface NewsGroup { id: string; date: string; items: { title: string; content: string }[]; notice?: string } // notice: 번호 없는 전체 안내(빌더에서 쓴 소식만)
export interface Post { id: string; title: string; date: string; content: string }
// 교회 주보(종이 주보 파일) — 빌더에서 교회가 올린 한글·워드·PDF·사진 파일
// fileType: 확장자(pdf·hwp·jpg…) / "images"(사진 여러 장, images에 순서대로) / "link"(링크)
export interface PaperBulletin { id: string; date: string; title: string; fileUrl: string; fileName: string; fileType: string; images: string[] }

export interface SiteContent {
  ownerId: string;
  churchName: string;
  primaryColor: string;
  logoUrl: string; // 교회가 직접 올린 로고(있으면 교단 마크보다 우선)
  denomination: Denomination | null;
  denominationWithLogo: boolean;
  denominationFullName: boolean;
  heroImageUrl: string;
  heroImages: string[];
  heroTransition: "slide" | "fade";
  heroMobileImages: string[]; // 휴대폰 전용 사진(있으면 휴대폰에선 이것만)
  heroImagePos: Record<string, string>; // 휴대폰에서 사진마다 보일 부분(사진 주소 → object-position)
  heroTextColor: string; // 메인 사진 위 글자 색(#RRGGBB). 기본 흰색
  homeCards: { title?: string; desc?: string; hidden?: boolean }[]; // 메인 바로가기 카드 문구(저장값 그대로, 화면에서 기본 문구로 채움)
  buildingImageUrl: string;
  buildingImagePos: string; // 보일 부분(object-position). 기본 "50% 50%"
  buildingImageShape: "portrait" | "landscape"; // PC 틀 모양. 기본 세로
  galleryImages: string[];
  // 교회 소개
  motto: { text: string; reference: string; label: string } | null;
  intro: string;
  vision: string;
  mission: string;
  visionItems: { title: string; desc: string }[];
  // 담임목사
  pastor: { name: string; role: string; photoUrl: string; greetingTitle: string; greeting: string } | null;
  // 섬기는 사람들(담임 + 부교역자) / 중직자
  staff: Person[];
  officers: Person[];
  // 예배
  worship: WorshipItem[];
  youtubeLink: string;
  sermonPlaylist: string; // 지난 예배 재생목록 주소(편집 화면 입력, 없으면 빈 값)
  worshipPhotos: Record<string, string>; // 예배 구분별 대표 사진
  worshipLayout: "row" | "column"; // (2026-12-14) 예배 사진 카드 PC 모양
  praiseEnabled: boolean;
  // 교회 일정(편집 화면 > 매주 업데이트). 꺼져 있으면(scheduleEnabled false) 메뉴·화면 모두 숨김
  scheduleEnabled: boolean;
  albumEnabled: boolean; // 앨범 메뉴(편집 화면 > 매주 업데이트 > 앨범 ON/OFF). 기본 켜짐
  albumOnHome: boolean; // 메인 화면에도 최신 앨범 4개 표시(편집 화면 > 게시판 > 앨범 "메인 화면에도 표시", 2026-12-03). 기본 꺼짐
  // 홈페이지 "온라인 주보" 메뉴 보이기(편집 화면 > 매주 업데이트). false면 온라인 주보가 있어도 숨김
  juboMenuEnabled: boolean;
  bannerMode: "photo" | "color" | "off";
  bannerColors: [string, string] | null;
  bannerPhotos: Record<string, string>;
  schedules: { id: string; date: string; endDate?: string; title: string }[];
  praiseIntro: string;
  praiseTeams: { name: string; time: string; place: string; leader: string; desc: string; photoUrl: string }[];
  newcomerIntro: string;
  newcomerSteps: { title: string; desc: string }[];
  newcomerContact: string;
  weeklySermonEnabled: boolean;
  nextSermon: { title: string; scripture: string; preacher: string; date: string } | null; // 꺼져 있거나 제목이 없으면 null
  sermonVideos: { title: string; speaker?: string; scripture?: string; youtubeVideoId: string; date?: string }[];
  // 주보에서 자동으로 쌓이는 설교 목록 + 지난 주보
  sermons: BulletinSummary[];
  bulletins: BulletinSummary[];
  paperBulletins: PaperBulletin[];
  latestBulletinId: string;
  // 소식
  news: NewsGroup[];
  columns: PastoralColumn[];
  prayers: Post[];
  // 연락처·위치
  address: string;
  addressDetail: string;
  shuttleInfo: string; // 차량 운행 안내(홈페이지 편집 화면 > 교회 기본 정보)
  naverMapLink: string; // 네이버 지도 버튼 링크/검색어(비면 주소로 검색)
  kakaoMapLink: string; // 카카오맵 버튼 링크/검색어
  // 주일학교/교육부서 메뉴(홈페이지 편집 화면 > 소개·소식)
  eduLabel: string;
  eduDepartments: { name: string; target: string; time: string; place: string; leader: string; desc: string; photoUrl: string }[];
  phone: string;
  email: string;
  sns: { label: string; url: string }[];
  snsFloating: boolean; // SNS 플로팅 버튼 표시(2026-12-08)
  offeringAccounts: { label: string; bank: string; number: string; holder: string }[]; // 헌금 계좌(2026-12-21) — footer
  // 앨범(홈페이지 편집 화면 > 소개·소식). 최신 날짜가 먼저
  albums: { id: string; title: string; date: string; photos: string[] }[];
  columnPosts: { id: string; title: string; date: string; photos: string[]; content: string }[]; // 목회 칼럼(홈페이지 편집 화면, 2026-12-01)
}

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
// 헌금 계좌(2026-12-21): 계좌번호가 있는 것만, 최대 3개
export function cleanOfferingAccounts(v: unknown): { label: string; bank: string; number: string; holder: string }[] {
  return (Array.isArray(v) ? v : [])
    .map((a) => ({ label: s(a?.label), bank: s(a?.bank), number: s(a?.number), holder: s(a?.holder) }))
    .filter((a) => a.number)
    .slice(0, 3);
}
// "www.youtube.com/@교회"처럼 https:// 없이 넣은 주소 → 앞에 붙여 줌(없으면 우리 사이트 안 주소로 읽혀 404, 2026-11-30)
const withScheme = (v: unknown) => { const t = s(v); return !t || /^https?:\/\//i.test(t) ? t : /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(t) ? `https://${t}` : ""; };
// 날짜만 뽑아 YYYY-MM-DD로("2026.07.23 ~ 25" → "2026-07-23"). 날짜가 없으면 ""
const normDate = (v: unknown) => {
  const m = s(v).match(/(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const isUrl = (v: unknown) => /^https?:\/\//.test(s(v));
// 사진 칸용: 예전 빌더는 사진을 data:image(base64)로 바로 저장했어서 그것도 사진으로 인정
const isImage = (v: unknown) => isUrl(v) || /^data:image\//.test(s(v));
// 예배 기본 디자인(public/worship-presets): 같은 사이트 파일이라 앞 주소를 떼고(로컬·교회 주소 어디서든 보이게),
// ?v= 를 붙여 Cloudflare가 배포 전 응답을 기억해 둔 것을 피함(2026-11-27). 파일을 바꾸면 v 숫자만 올리면 됨
export const PRESET_VER = "2";
export const presetSrc = (u: string) => {
  const m = /^(?:https:\/\/website\.stayon-platform\.com)?(\/(?:worship|edu)-presets\/[^?]+)/.exec(u); // edu-presets: 주일학교 기본 디자인(2026-11-30)
  return m ? `${m[1]}?v=${PRESET_VER}` : u;
};

// 주보 문서에서 예배 시간 목록 — BulletinView.tsx 표시 규칙과 동일
function bulletinWorship(b: any): WorshipItem[] {
  const out: WorshipItem[] = [];
  arr(b?.sundayServices).forEach((svc) => {
    let title = "", time = "", place = "";
    if (typeof svc === "string") {
      const p = svc.split(",").map((x) => x.trim());
      title = p[0] || "주일 예배"; time = p[1] || ""; place = p[2] || "";
    } else if (svc && typeof svc === "object") {
      title = s(svc.name) || "주일 예배"; time = s(svc.time); place = s(svc.location);
    }
    if (title || time) out.push({ group: "주일예배", title, time, place });
  });
  const ev = b?.sundayEveningService;
  if (ev && ev.enabled !== false && (s(ev.name) || s(ev.time))) {
    out.push({ group: "주일예배", title: s(ev.name) || "주일 오후 예배", time: s(ev.time), place: s(ev.location) });
  }
  const mw = b?.midweekServices;
  if (mw && mw.enabled !== false) {
    const labels: Record<string, string> = { wednesday: "수요예배", friday: "금요기도회", dawn: "새벽기도회" };
    ["wednesday", "friday", "dawn"].forEach((k) => {
      const m = mw[k];
      if (m && (s(m.title) || s(m.dateTime))) {
        out.push({ group: "주중예배", title: s(m.name) || labels[k], time: s(m.dateTime) });
      }
    });
  }
  return out;
}

// 설교자: 주보의 설교자 칸 → 비어 있으면 예배 순서에서 "설교" 순서, 그다음 "말씀 선포" 순서의 담당자(숨긴 순서 제외).
// "말씀 봉독"처럼 설교자가 아닌 순서는 쓰지 않음
const bulletinPreacher = (d: any): string => {
  if (s(d?.preacher)) return s(d.preacher);
  const secs = arr(d?.sections).filter((x) => x && !x.hidden && s(x.value));
  const hit = secs.find((x) => s(x.label).includes("설교")) || secs.find((x) => s(x.label).includes("선포"));
  return hit ? s(hit.value) : "";
};

const summarize = (id: string, d: any): BulletinSummary => ({
  id,
  date: s(d.date),
  title: s(d.title) || s(d.subtitle),
  scripture: s(d.scripture),
  preacher: bulletinPreacher(d),
  status: s(d.status),
});

// 편집 화면 "이번 주 말씀"(주보와 연동)용(2026-12-04): 홈페이지에 나가는 가장 최근 주보 설교(제목이나 본문이 있는 것)
export function latestBulletinSermon(owner: OwnerData): { date: string; title: string; scripture: string; preacher: string } | null {
  const list = owner.list.map((x) => summarize(x.id, x.data))
    .filter((x) => (x.title || x.scripture) && x.date && (!x.status || x.status === "published"))
    .sort((a, z) => z.date.localeCompare(a.date));
  const b = list[0];
  return b ? { date: b.date, title: b.title, scripture: b.scripture, preacher: b.preacher } : null;
}

// 주보 쪽 원본 데이터(교회 계정 하나당 한 번만 조회 — 빌더 미리보기에서 글자 칠 때마다 다시 부르지 않게)
// paperFiles(2026-12-08): 주보 편집 "종이 주보"에서 올린 파일(paperJuboFiles). 예전엔 홈페이지에 안 나와서 한 번 올리면 양쪽에 다 나오게 합침
export interface OwnerData { list: { id: string; data: any }[]; userStatus: string; columns: PastoralColumn[]; churchName?: string; paperFiles?: PaperBulletin[] }

// 주보 편집에서 올린 종이 주보 → 홈페이지 "교회 주보" 한 줄. PDF는 한 파일씩, 같은 날짜 사진은 한 묶음(올린 순서대로)
async function fetchPaperFiles(ownerId: string): Promise<PaperBulletin[]> {
  const snap = await getDocs(query(collection(db, "paperJuboFiles"), where("ownerId", "==", ownerId)));
  const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))
    .filter((x) => isUrl(x.fileUrl))
    .sort((a, z) => (a.createdAt?.toMillis?.() || 0) - (z.createdAt?.toMillis?.() || 0));
  const out: PaperBulletin[] = [];
  const imgByDate = new Map<string, PaperBulletin>();
  rows.forEach((x) => {
    const date = s(x.date);
    const pdf = s(x.fileType) === "application/pdf" || /\.pdf$/i.test(s(x.fileName));
    if (pdf) { out.push({ id: `admin-${x.id}`, date, title: s(x.title) || `${date.replace(/-/g, ".")} 주보`, fileUrl: s(x.fileUrl), fileName: s(x.fileName), fileType: "pdf", images: [] }); return; }
    const g = imgByDate.get(date);
    if (g) { g.images.push(s(x.fileUrl)); return; }
    const item: PaperBulletin = { id: `admin-${x.id}`, date, title: s(x.title) || `${date.replace(/-/g, ".")} 주보`, fileUrl: s(x.fileUrl), fileName: s(x.fileName), fileType: "images", images: [s(x.fileUrl)] };
    imgByDate.set(date, item);
    out.push(item);
  });
  return out;
}

// maxCount: 교회 홈페이지 첫 화면을 빨리 띄우려고 최근 주보 몇 개만 먼저 받을 때 씀(나머지는 뒤에서 전체 조회)
export async function fetchOwnerData(ownerIdRaw: unknown, maxCount?: number): Promise<OwnerData> {
  const ownerId = s(ownerIdRaw);
  let list: { id: string; data: any }[] = [];
  let userStatus = "";
  let churchName = "";
  if (ownerId) {
    try {
      const constraints = [
        where("authorId", "==", ownerId),
        where("status", "in", ["published", "archived"]),
        orderBy("date", "desc"),
        ...(maxCount ? [limit(maxCount)] : []),
      ];
      // 따로 받음(2026-11-27): 보안 규칙상 방문자는 users 문서를 못 읽을 수 있음 → 그래도 주보 목록은 나오게
      const [qs, userSnap] = await Promise.allSettled([
        getDocs(query(collection(db, "bulletins"), ...constraints)),
        getDoc(doc(db, "users", ownerId)),
      ]);
      if (qs.status === "fulfilled") list = qs.value.docs.map((d) => ({ id: d.id, data: d.data() }));
      else console.error("교회 홈페이지용 주보 데이터 조회 실패:", qs.reason);
      if (userSnap.status === "fulfilled") {
        userStatus = s(userSnap.value.data()?.status);
        churchName = s(userSnap.value.data()?.churchName);
      } else {
        // 방문자: 회원 정보 대신 공개 등급(planTiers)으로(2026-12-04). 모르면 "" → 예전처럼 다 보임
        userStatus = s(await fetchPlanTier(ownerId));
      }
    } catch (e) {
      console.error("교회 홈페이지용 주보 데이터 조회 실패:", e);
    }
  }
  const latestDoc = list.find((x) => x.data.status === "published") || list[0] || null;
  let columns: PastoralColumn[] = [];
  if (ownerId && latestDoc?.data.pastoralColumnsEnabled === true && hasTierOrAbove(userStatus, "standard") /* 목회 칼럼 스탠다드부터(2026-12-04) */) {
    try {
      columns = (await fetchPastoralColumns(ownerId)).filter((c) => s(c.title) || s(c.content));
    } catch (e) {
      console.error("목회 칼럼 조회 실패:", e);
    }
  }
  let paperFiles: PaperBulletin[] = [];
  if (ownerId) {
    try { paperFiles = await fetchPaperFiles(ownerId); } catch (e) { console.error("종이 주보 파일 조회 실패:", e); }
  }
  return { list, userStatus, columns, churchName, paperFiles };
}

// 브라우저 저장용으로 줄인 주보 데이터: 최신 주보는 전부, 나머지는 홈페이지 목록·소식에 쓰는 칸만
// (buildSiteContent가 지난 주보에서 읽는 칸: 날짜·제목·성경·설교자·상태·공지)
export function trimOwnerForCache(owner: OwnerData): OwnerData {
  const latest = owner.list.find((x) => x.data.status === "published") || owner.list[0] || null;
  return {
    ...owner,
    list: owner.list.map((x) => (x === latest ? x : {
      id: x.id,
      data: {
        date: x.data.date, title: x.data.title, subtitle: x.data.subtitle, scripture: x.data.scripture,
        preacher: bulletinPreacher(x.data), status: x.data.status, announcements: x.data.announcements,
      },
    })),
  };
}

// 홈페이지 빌더(BuilderPage) 입력칸에 미리 채워 넣을 값 — 온라인 주보에 들어 있는 내용.
// 주보 데이터는 읽기만 하고, 빌더에서 고친 내용을 주보로 되돌려 쓰는 일은 절대 하지 않는다.
// 표시 규칙(켜짐/꺼짐, 요금제)은 buildSiteContent와 같다 — 홈페이지에 실제로 보이는 주보 내용과 일치하게
export interface BuilderDefaults {
  text: Partial<Record<"mottoText" | "mottoReference" | "vision" | "mission" | "churchName" | "phone" | "email" | "address" | "locationDetail" | "intro" | "pastor" | "pastorRole" | "pastorMessage" | "pastorTagline" | "pastorPhotoUrl" | "youtubeLink" | "instagramLink" | "logoUrl", string>>;
  worshipServices: { title: string; time: string; place: string; note: string; group: string }[];
  staffMembers: { role: string; name: string; department: string; phone: string; email: string; photoUrl: string }[];
  layLeaders: { role: string; name: string; department: string; photoUrl: string }[];
  // 주보의 교회 사진 — 빌더에 사진을 안 올리면 홈페이지 교회 소개 사진으로 대신 나옴(편집 칸에 복사하진 않음)
  churchImage: string;
}

export function builderDefaultsFromBulletin(owner: OwnerData): BuilderDefaults | null {
  const latest = owner.list.find((x) => x.data.status === "published") || owner.list[0] || null;
  if (!latest) return null;
  const b: any = latest.data;
  const g = b.pastorGreeting || {};
  const senior = b.seniorPastorEnabled !== false && s(b.seniorPastor?.name) ? b.seniorPastor : null;
  const greetingOn = hasTierOrAbove(owner.userStatus, "standard") && b.pastorGreetingEnabled !== false;
  const text: BuilderDefaults["text"] = {
    churchName: owner.churchName || "",
    phone: g.phoneSectionEnabled !== false ? s(g.churchPhone) : "",
    email: s(g.email),
    address: b.addressEnabled !== false ? s(b.churchAddress) : "",
    locationDetail: b.addressEnabled !== false ? s(b.churchAddressDetail) : "",
    intro: b.churchIntroEnabled !== false ? s(b.churchIntro) : "",
    mottoText: b.mottoEnabled !== false ? s(b.mottoText) : "",
    mottoReference: b.mottoEnabled !== false ? s(b.mottoReference) : "",
    vision: b.churchVisionEnabled !== false ? s(b.churchVision) : "",
    mission: b.churchMissionEnabled !== false ? s(b.churchMission) : "",
    pastor: s(senior?.name),
    pastorRole: s(senior?.role),
    pastorMessage: greetingOn ? s(g.content) : "",
    pastorTagline: greetingOn ? s(g.greetingText) : "",
    pastorPhotoUrl: isImage(senior?.photoUrl) ? s(senior.photoUrl) : "",
    youtubeLink: b.snsEnabled !== false ? withScheme(b.youtubeChannelUrl) : "",
    instagramLink: b.snsEnabled !== false ? s(b.snsInstagram) : "",
    // 주보 관리자 화면의 교회 로고(로고 켠 경우) — 홈페이지 상단 로고도 이걸 먼저 씀
    logoUrl: b.churchLogoEnabled !== false && isImage(b.churchLogo) ? s(b.churchLogo) : "",
  };
  Object.keys(text).forEach((k) => { if (!text[k as keyof typeof text]) delete text[k as keyof typeof text]; });
  return {
    text,
    worshipServices: bulletinWorship(b).map((w) => ({ title: w.title, time: w.time, place: w.place || "", note: "", group: w.group })),
    staffMembers: b.ministersEnabled !== false
      ? arr(b.ministers).filter((m) => s(m?.name) && ministerShown(m)).map((m) => ({
          role: s(m.role), name: s(m.name), department: "", phone: s(m.phone), email: "",
          photoUrl: [m.photoUrl, m.photoURL].find(isImage) || "",
        }))
      : [],
    layLeaders: b.officersEnabled !== false
      ? arr(b.officers).filter((o) => s(o?.name)).map((o) => ({ role: s(o.position), name: s(o.name), department: s(o.duty), photoUrl: isImage(o.photoUrl) ? s(o.photoUrl) : "" }))
      : [],
    churchImage: isImage(b.churchImage) ? s(b.churchImage) : "",
  };
}

export function buildSiteContent(site: ChurchSite, owner: OwnerData): SiteContent {
  const ownerId = s(site.ownerId);
  // (2026-11-17) "홈페이지만 사용"이거나 운영자가 먼저 만들어 아직 교회 계정을 연결하지 않은 사이트(pendingOwner)면
  // 소유 계정 주보를 전혀 안 읽음 — 소유자가 운영자 계정일 때 운영자 주보(스테이온교회) 소식·주보가 섞여 나왔음
  const noBulletin = site.dataSource === "website" || (site as { pendingOwner?: boolean }).pendingOwner === true;
  const { userStatus } = owner;
  const list = noBulletin ? [] : owner.list;
  const columns = noBulletin ? [] : owner.columns;
  const latest = list.find((x) => x.data.status === "published") || list[0] || null;
  // 교회 정보(담임목사·섬기는 사람들·예배·소개·주소 등)를 주보에서 가져올지: "custom"(주보와 다르게)·
  // "website"(홈페이지만)이면 주보 정보를 쓰지 않고 홈페이지 편집 화면 입력값만 씀.
  // 주보 목록·교회 소식·설교 같은 주보 페이지는 그대로 주보에서 가져옴
  const useBulletinInfo = site.dataSource !== "custom" && site.dataSource !== "website";
  const b: any = useBulletinInfo ? (latest?.data || {}) : {};

  // 담임목사: 주보 인사말(스탠다드 이상) → 없으면 빌더 입력
  const senior = b.seniorPastorEnabled !== false && s(b.seniorPastor?.name) ? b.seniorPastor : null;
  const g = b.pastorGreeting || {};
  const greetingOn = hasTierOrAbove(userStatus, "standard") && b.pastorGreetingEnabled !== false &&
    (s(g.greetingText) || s(g.content));
  // (2026-12-02) 담임목사 소개는 홈페이지 편집 화면에 넣은 값이 먼저. 비어 있는 칸만 주보 내용으로 채움
  //  (주보 내용을 쓰고 싶으면 편집 화면의 [불러오기]로 가져옴)
  const pastorName = s(site.pastor) || s(senior?.name);
  const pastor = pastorName || greetingOn || s(site.pastorMessage)
    ? {
        name: pastorName,
        role: s(site.pastorRole) || s(senior?.role) || "담임목사",
        photoUrl: (isImage(site.pastorPhotoUrl) ? s(site.pastorPhotoUrl) : "") || (isImage(senior?.photoUrl) ? s(senior.photoUrl) : ""),
        greetingTitle: s(site.pastorTagline) || (greetingOn ? s(g.greetingText) : ""),
        greeting: s(site.pastorMessage) || (greetingOn ? s(g.content) : ""),
      }
    : null;

  // 섬기는 사람들: 주보(담임 + 부교역자) → 없으면 빌더
  const bulletinStaff: Person[] = [];
  if (senior) bulletinStaff.push({ role: s(senior.role) || "담임목사", name: s(senior.name), desc: s(senior.description), photoUrl: isImage(senior.photoUrl) ? s(senior.photoUrl) : "" });
  if (b.ministersEnabled !== false) {
    arr(b.ministers).filter((m) => s(m?.name) && ministerShown(m)).forEach((m) => bulletinStaff.push({
      role: s(m.role), name: s(m.name), desc: s(m.description),
      photoUrl: [m.photoUrl, m.photoURL].find(isImage) || "",
    }));
  }
  const builderStaff: Person[] = arr(site.staffMembers).filter((m) => s(m?.name)).map((m) => ({
    role: s(m.role), name: s(m.name), department: s(m.department), photoUrl: isImage(m.photoUrl) ? s(m.photoUrl) : "",
  }));
  const bulletinOfficers: Person[] = b.officersEnabled !== false
    ? arr(b.officers).filter((o) => s(o?.name)).map((o) => ({ role: s(o.position), name: s(o.name), desc: s(o.duty), photoUrl: isImage(o.photoUrl) ? s(o.photoUrl) : "" }))
    : [];
  const builderOfficers: Person[] = arr(site.layLeaders).filter((o) => s(o?.name)).map((o) => ({
    role: s(o.role), name: s(o.name), department: s(o.department), photoUrl: isImage(o.photoUrl) ? s(o.photoUrl) : "",
  }));

  // 예배: 홈페이지 편집 화면(worshipServices, 구버전 worshipTime) → 비어 있으면 주보 (2026-12-02 홈페이지 입력값 먼저)
  let worship: ReturnType<typeof bulletinWorship> = arr(site.worshipServices).filter((w) => s(w?.title) || s(w?.time)).map((w) => ({
    group: s(w.group) || "예배 시간", title: s(w.title), time: s(w.time), place: s(w.place), note: s(w.note),
  }));
  if (worship.length === 0 && s(site.worshipTime)) worship = [{ group: "예배 시간", title: "예배 안내", time: s(site.worshipTime) }];
  if (worship.length === 0) worship = bulletinWorship(b);

  // 교회 소식: 주보 공지(주보별 묶음) + 빌더에 직접 쓴 소식
  const news: NewsGroup[] = list
    .map((x) => ({
      id: x.id,
      date: normDate(x.data.date),
      items: arr(x.data.announcements).map((a) => ({ title: s(a?.title), content: s(a?.content) })).filter((a) => a.title || a.content),
    }))
    .filter((n) => n.items.length > 0);
  const bulletinNewsIds = new Set(news.map((n) => n.id));
  arr(site.newsItems).forEach((n, i) => {
    // 날짜는 등록일(날짜만). 예전에 자유롭게 적은 "2026.07.23 ~ 25" 같은 값도 날짜만
    // 한 건에 1번·2번… 여러 소식(items). 예전 데이터는 title/content 한 개
    const lines = (arr(n?.items).length ? arr(n.items) : [{ title: n?.title, content: n?.content }])
      .map((a) => ({ title: s(a?.title), content: s(a?.content) })).filter((a) => a.title || a.content);
    const notice = s(n?.notice);
    if (lines.length || notice) news.push({ id: s(n?.id) || `site-${i}`, date: normDate(n.date), items: lines, notice });
  });
  // 같은 날짜에 주보 소식과 홈페이지 소식이 둘 다 있으면 홈페이지 것만 보여 줌
  // (홈페이지·주보 저장 때 "반대쪽에도 반영할까요?"로 서로 맞추고, "아니오"면 홈페이지 내용 유지)
  const siteNewsDates = new Set(news.filter((n) => !bulletinNewsIds.has(n.id)).map((n) => n.date).filter(Boolean));
  for (let i = news.length - 1; i >= 0; i--) {
    if (bulletinNewsIds.has(news[i].id) && siteNewsDates.has(news[i].date)) news.splice(i, 1);
  }
  // 종이 주보 자동 분석으로 교회가 넣은 교회 소식(주보 한 부 = 한 묶음)
  arr(site.paperBulletins).forEach((p) => {
    const items = arr(p?.news).map((a) => ({ title: s(a?.title), content: s(a?.content) })).filter((a) => a.title || a.content);
    if (items.length) news.push({ id: `paper-${s(p.id)}`, date: normDate(p.date), items });
  });
  news.sort((a, z) => z.date.localeCompare(a.date));

  // 종이 주보 자동 분석으로 넣은 설교 — 온라인 주보 설교와 날짜순으로 같이 보임
  const paperSermons: BulletinSummary[] = arr(site.paperBulletins).flatMap((p) =>
    arr(p?.sermons).filter((x) => s(x?.title) || s(x?.scripture)).map((x, k) => ({
      id: `paper-${s(p.id)}-${k}`, date: s(p.date), title: s(x.title), scripture: s(x.scripture),
      preacher: s(x.preacher), status: "", fileUrl: isUrl(p.fileUrl) ? s(p.fileUrl) : "",
    })));

  const address = s(site.address) || (b.addressEnabled !== false ? s(b.churchAddress) : "");
  const sns: { label: string; url: string }[] = [];
  // 같은 종류(유튜브 등)가 주보·빌더 양쪽에 있으면 주보 것 하나만
  // 링크를 https:// 없이 넣어도(예: instagram.com/아이디) 앞에 붙여서 인정(2026-11-24). 인스타그램은 @아이디 만 넣어도 됨
  const fixUrl = (label: string, v: unknown) => {
    const t = s(v).replace(/\s+/g, "");
    if (!t) return "";
    if (/^https?:\/\//i.test(t)) return t;
    if (label === "인스타그램" && /^@?[A-Za-z0-9._]{1,30}$/.test(t) && !t.includes(".com")) return `https://www.instagram.com/${t.replace(/^@/, "")}/`;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(t) ? `https://${t}` : "";
  };
  const addSns = (label: string, url: unknown) => { const u = fixUrl(label, url); if (u && isUrl(u) && !sns.some((x) => x.url === u || x.label === label)) sns.push({ label, url: u }); };
  // 같은 종류는 먼저 넣은 것 하나만 → 홈페이지 편집 화면 링크 먼저, 없는 종류만 주보에서(2026-12-02)
  addSns("유튜브", site.youtubeLink);
  addSns("인스타그램", site.instagramLink);
  addSns("카카오톡 채널", site.kakaoLink);
  addSns("네이버 밴드", (site as { bandLink?: string }).bandLink);
  if (b.snsEnabled !== false) {
    addSns("유튜브", b.youtubeChannelUrl);
    addSns("네이버 블로그", b.snsNaverBlog);
    addSns("인스타그램", b.snsInstagram);
    addSns("스레드", b.snsThreads);
    addSns("네이버 밴드", b.snsBand);
  }

  const summaries = list.map((x) => summarize(x.id, x.data));
  // label: 주보 편집 화면 "화면에 표시할 제목"(주제 성구 / 표어 / 직접 입력)과 같게
  const mottoLabel = b.mottoLabelType === "motto" ? "표어"
    : b.mottoLabelType === "custom" ? (s(b.mottoCustomLabel) || "표어")
    : "주제 성구";
  // 주보 표어 → 없으면(2·3번 교회 등) 홈페이지 편집 화면 > 교회소개의 표어
  // (2026-12-02) 홈페이지 편집 화면 표어 먼저 → 비어 있으면 주보 표어
  const motto = s(site.mottoText) ? { text: s(site.mottoText), reference: s(site.mottoReference), label: b.mottoEnabled !== false && s(b.mottoText) ? mottoLabel : "표어" }
    : b.mottoEnabled !== false && s(b.mottoText) ? { text: s(b.mottoText), reference: s(b.mottoReference), label: mottoLabel } : null;

  return {
    ownerId,
    churchName: s(site.churchName) || "우리 교회",
    primaryColor: s(site.primaryColor) || "#1B3A6B",
    // 로고: 주보 로고(켠 경우) → 없으면 빌더에 올린 로고
    logoUrl: site.hideLogo === true ? "" : ((isImage(site.logoUrl) ? s(site.logoUrl) : "") || (b.churchLogoEnabled !== false && isImage(b.churchLogo) ? s(b.churchLogo) : "")),
    denomination: resolveDenomination(site.denomination),
    denominationWithLogo: site.denominationWithLogo === true,
    denominationFullName: site.denominationFullName === true,
    heroImageUrl: isImage(site.heroImageUrl) ? s(site.heroImageUrl) : "",
    heroImages: arr(site.heroImages).filter(isImage).length
      ? arr(site.heroImages).filter(isImage)
      : (isImage(site.heroImageUrl) ? [s(site.heroImageUrl)] : []),
    heroTransition: site.heroTransition === "fade" ? "fade" : "slide",
    heroMobileImages: arr(site.heroMobileImages).filter(isImage),
    heroImagePos: Object.fromEntries(Object.entries(site.heroImagePos && typeof site.heroImagePos === "object" ? site.heroImagePos : {})
      .filter(([, v]) => typeof v === "string" && /^\d{1,3}% \d{1,3}%$/.test(v))) as Record<string, string>,
    homeCards: Array.isArray(site.homeCards) ? site.homeCards : [],
    heroTextColor: /^#[0-9a-f]{6}$/i.test(s(site.heroTextColor)) ? s(site.heroTextColor) : "#FFFFFF",
    // 교회 사진: 빌더의 "교회 전경 사진" → 없으면 주보 편집 화면의 교회 이미지(교회 소개용)
    buildingImageUrl: isImage(site.buildingImageUrl) ? s(site.buildingImageUrl) : (isImage(b.churchImage) ? s(b.churchImage) : ""),
    buildingImagePos: /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/.test(s(site.buildingImagePos)) ? s(site.buildingImagePos) : "50% 50%",
    buildingImageShape: site.buildingImageShape === "landscape" ? "landscape" : "portrait",
    galleryImages: arr(site.galleryImages).filter(isImage),
    motto,
    // (2026-12-02) 교회 정보는 모두 홈페이지 편집 화면 값 먼저 → 비어 있는 칸만 주보 내용
    intro: s(site.intro) || (b.churchIntroEnabled !== false ? s(b.churchIntro) : ""),
    vision: s(site.vision) || (b.churchVisionEnabled !== false ? s(b.churchVision) : ""),
    mission: s(site.mission) || (b.churchMissionEnabled !== false ? s(b.churchMission) : ""),
    visionItems: arr(site.visionItems).filter((v) => s(v?.title) || s(v?.desc)).map((v) => ({ title: s(v.title), desc: s(v.desc) })),
    pastor,
    // 편집 화면에서 끈 칸은 비워서 메뉴·화면 모두 숨김(2026-11-17)
    staff: (site as { staffEnabled?: boolean }).staffEnabled === false ? [] : (builderStaff.length > 0 ? builderStaff : bulletinStaff),
    officers: (site as { officersEnabled?: boolean }).officersEnabled === false ? [] : (builderOfficers.length > 0 ? builderOfficers : bulletinOfficers),
    worship,
    youtubeLink: withScheme(site.youtubeLink) || withScheme(b.youtubeChannelUrl),
    praiseEnabled: site.praiseEnabled === true,
    scheduleEnabled: site.scheduleEnabled === true,
    albumEnabled: site.albumEnabled !== false,
    albumOnHome: (site as { albumOnHome?: boolean }).albumOnHome === true,
    juboMenuEnabled: (site as { juboMenuEnabled?: boolean }).juboMenuEnabled !== false,
    bannerMode: site.bannerMode === "color" || site.bannerMode === "off" ? site.bannerMode : "photo",
    bannerColors: Array.isArray(site.bannerColors) && site.bannerColors.length === 2 ? [s(site.bannerColors[0]), s(site.bannerColors[1])] : null,
    bannerPhotos: Object.fromEntries(Object.entries(site.bannerPhotos && typeof site.bannerPhotos === "object" ? site.bannerPhotos : {})
      .filter(([, v]) => typeof v === "string" && /^https?:\/\//.test(v))) as Record<string, string>,
    schedules: arr(site.schedules)
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(s(x?.date)) && s(x?.title))
      // 끝나는 날이 시작보다 뒤일 때만(여러 날 일정)
      .map((x, i) => { const e = s(x.endDate); return { id: s(x.id) || String(i), date: s(x.date), title: s(x.title), ...(/^\d{4}-\d{2}-\d{2}$/.test(e) && e > s(x.date) ? { endDate: e } : {}) }; })
      .sort((a, z) => a.date.localeCompare(z.date)),
    praiseIntro: s(site.praiseIntro),
    praiseTeams: arr(site.praiseTeams).filter((x) => s(x?.name)).map((x) => ({
      name: s(x.name), time: s(x.time), place: s(x.place), leader: s(x.leader), desc: s(x.desc), photoUrl: isImage(x.photoUrl) ? s(x.photoUrl) : "",
    })),
    newcomerIntro: (site as { newcomerEnabled?: boolean }).newcomerEnabled === false ? "" : s(site.newcomerIntro),
    newcomerSteps: (site as { newcomerEnabled?: boolean }).newcomerEnabled === false ? [] : arr(site.newcomerSteps).filter((x) => s(x?.title) || s(x?.desc)).map((x) => ({ title: s(x.title), desc: s(x.desc) })),
    newcomerContact: (site as { newcomerEnabled?: boolean }).newcomerEnabled === false ? "" : s(site.newcomerContact),
    weeklySermonEnabled: site.weeklySermonEnabled !== false,
    nextSermon: site.nextSermonEnabled === true && s(site.nextSermon?.title)
      ? { title: s(site.nextSermon?.title), scripture: s(site.nextSermon?.scripture), preacher: s(site.nextSermon?.preacher), date: s(site.nextSermon?.date) }
      : null,
    worshipLayout: site.worshipCardLayout === "column" ? "column" : "row", // (2026-12-14)
    worshipPhotos: Object.fromEntries(Object.entries((site.worshipGroupPhotos || {}) as Record<string, unknown>).filter(([, v]) => isImage(v)).map(([k, v]) => [k, presetSrc(s(v))])), // 기본 디자인은 같은 사이트 파일이라 앞 주소를 떼서 어느 주소(로컬·교회 주소)에서도 보이게
    sermonPlaylist: /[?&]list=[\w-]+/.test(s(site.sermonPlaylistUrl)) ? s(site.sermonPlaylistUrl) : "",
    // 이미 주소 전체로 저장된 영상(라이브 주소 등)도 여기서 ID만 뽑아 씀(2026-11-30)
    sermonVideos: site.onlineWorshipEnabled === false ? [] : arr(site.sermons).filter((v) => s(v?.youtubeVideoId))
      .map((v) => ({ ...v, youtubeVideoId: extractYoutubeId(s(v.youtubeVideoId)) })),
    sermons: (() => {
      const list = summaries.filter((x) => x.title || x.scripture).concat(paperSermons)
        .sort((a, z) => z.date.localeCompare(a.date));
      // 이번 주 말씀(편집 화면 > 매주 업데이트): 주보와 연동하지 않거나(2·3번) 주보 설교가 없을 때 맨 앞에
      const w = (site.weeklySermon || {}) as Record<string, unknown>;
      if (s(w.title)) {
        // 같은 날짜 주보가 있으면 그 주보 설교 자리에 이번 주 말씀을 보여 줌(홈페이지 내용 우선)
        const wDate = normDate(w.date);
        const same = wDate ? list.findIndex((x) => normDate(x.date) === wDate) : -1;
        if (same >= 0) {
          list[same] = { ...list[same], title: s(w.title), scripture: s(w.scripture), preacher: s(w.preacher) };
        } else if (!useBulletinInfo || list.length === 0 || (wDate && wDate > normDate(list[0].date))) {
          // 주보와 연동하지 않거나, 주보 설교가 없거나, 주보보다 더 최근 날짜면 맨 앞에
          // (2026-12-04) 단, 날짜가 적힌 이번 주 말씀이 더 최근 주보 설교보다 옛날이면 날짜 순서 자리에 넣음
          //  — "주보와 다르게"(custom) 교회에서 지난주(11/22) 말씀이 11/29 주보 설교보다 앞에 나오던 문제
          const item = { id: "site-weekly", date: s(w.date), title: s(w.title), scripture: s(w.scripture), preacher: s(w.preacher), status: "" };
          const at = wDate ? list.findIndex((x) => normDate(x.date) < wDate) : 0;
          list.splice(at < 0 ? list.length : at, 0, item);
        }
      }
      return list;
    })(),
    bulletins: summaries,
    // 홈페이지에서 올린 주보 + 주보 편집에서 올린 주보(2026-12-08, 같은 파일은 한 번만)
    paperBulletins: (() => {
      const fromSite: PaperBulletin[] = arr(site.paperBulletins)
        .filter((p) => isUrl(p?.fileUrl))
        .map((p) => ({ id: s(p.id), date: s(p.date), title: s(p.title), fileUrl: s(p.fileUrl), fileName: s(p.fileName), fileType: s(p.fileType).toLowerCase(),
          images: arr(p.images).filter(isUrl).map((u) => s(u)) }));
      const urls = new Set(fromSite.flatMap((p) => [p.fileUrl, ...p.images]));
      const fromAdmin = (noBulletin ? [] : owner.paperFiles || []).filter((p) => !urls.has(p.fileUrl));
      return [...fromSite, ...fromAdmin].sort((a, z) => z.date.localeCompare(a.date));
    })(),
    latestBulletinId: latest?.id || "",
    news,
    columns,
    prayers: arr((site as any).prayerPosts)
      .filter((p) => s(p?.title) || s(p?.content))
      .map((p, i) => ({ id: s(p.id) || String(i), title: s(p.title), date: s(p.date), content: s(p.content) }))
      .sort((a, z) => z.date.localeCompare(a.date)),
    address,
    addressDetail: s(site.locationDetail) || (b.addressEnabled !== false ? s(b.churchAddressDetail) : ""),
    shuttleInfo: s(site.shuttleInfo),
    naverMapLink: s(site.naverMapLink),
    kakaoMapLink: s(site.kakaoMapLink),
    eduLabel: s(site.eduMenuLabel) || "주일학교",
    eduDepartments: arr(site.eduDepartments).filter((d) => s(d?.name)).map((d) => ({
      name: s(d.name), target: s(d.target), time: s(d.time), place: s(d.place), leader: s(d.leader), desc: s(d.desc),
      photoUrl: isImage(d.photoUrl) ? presetSrc(s(d.photoUrl)) : "",
    })),
    phone: s(site.phone) || (b.pastorGreeting?.phoneSectionEnabled !== false ? s(b.pastorGreeting?.churchPhone) : ""),
    email: s(site.email) || s(b.pastorGreeting?.email),
    sns,
    snsFloating: site.snsFloating === true,
    offeringAccounts: cleanOfferingAccounts(site.offeringAccounts),
    albums: arr(site.albums)
      .filter((a) => s(a?.title) || arr(a?.photos).some(isImage))
      .map((a, i) => ({ id: s(a.id) || String(i), title: s(a.title) || "앨범", date: s(a.date), photos: arr(a.photos).filter(isImage) }))
      .sort((a, z) => z.date.localeCompare(a.date)),
    columnPosts: arr((site as { columnPosts?: unknown[] }).columnPosts)
      .filter((a) => s(a?.title))
      .map((a, i) => ({ id: s(a.id) || `col${i}`, title: s(a.title), date: s(a.date), photos: arr(a.photos).filter(isImage).slice(0, 5), content: s(a.content) }))
      .sort((a, z) => z.date.localeCompare(a.date)),
  };
}

export async function loadSiteContent(site: ChurchSite): Promise<SiteContent> {
  return buildSiteContent(site, await fetchOwnerData(site.ownerId));
}

// 고정 QR 주소 — 교회 관리자 화면(AdminDashboard.tsx fixedViewUrl)에서 발급하는 QR과 완전히 같은 주소.
// 절대 다른 주소로 바꾸지 말 것(이미 인쇄된 QR이 이 주소를 가리킨다)
export const fixedBulletinUrl = (ownerId: string) => `https://bulletin.stayon-platform.com/view/${ownerId}`;
