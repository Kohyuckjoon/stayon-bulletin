// 종이 주보 만들기(2026-11-17) — A4 가로 한 장 양면 인쇄 후 반으로 접는 4면 주보.
//  바깥면 = [4면(뒷면) | 1면(표지)], 안쪽면 = [2면 | 3면]. 한 면 크기는 A5(148.5 × 210mm)
// 저장 위치: churchSites/{주소}.paperJubo (홈페이지 편집 화면 > "교회 주보" 탭)

// table: 표(머리 줄 + 여러 줄), heading: 면 맨 위 큰 제목(2026-11-27, 21 표 정리형 디자인과 함께 추가)
// image: 그림 한 장(성도님이 그린 그림 등), summary: 설교 요약(번호 요점 + 질문) — 2026-12-03, 22 그림 · 설교요약형과 함께 추가
export type PjBlockType = "cover" | "list" | "order" | "kv" | "text" | "table" | "heading" | "image" | "summary";
export type PjImageSize = "s" | "m" | "l" | "xl";
export type PjMarker = "number" | "bullet" | "none";

export interface PjRow { label: string; value: string }

export interface PjCover {
  founded: string; issue: string; date: string;
  motto: string;      // 표어(교회비전 등) 큰 글씨
  slogan: string;     // 표어 아래 짧은 문구
  verse: string; verseRef: string;
  lines: string[];    // 1. 예배로! 같은 짧은 줄
  denomination: string; churchName: string; englishName: string;
  pastor: string; phone: string; address: string; email: string;
  imageUrl: string;   // 표지 사진(선택)
  logoUrl?: string;   // 교회 로고 이미지(선택, 22 디자인 표지에서 교회 이름 아래)
}

export interface PjBlock {
  id: string;
  type: PjBlockType;
  title: string;
  subtitle?: string;  // 제목 오른쪽 작은 글씨(예배 시간 등)
  note?: string;      // 제목 아래 오른쪽 정렬 한 줄(인도 : ○○○ 목사)
  marker?: PjMarker;  // 목록 앞 표시
  items?: string[];   // 목록 줄
  rows?: PjRow[];     // 순서(점선)·항목(왼쪽:오른쪽)
  text?: string;      // 글
  cover?: PjCover;
  // 표: Firestore는 배열 안 배열을 못 담아서 줄마다 { c: [칸들] }
  head?: string[];          // 머리 줄(비우면 머리 줄 없음)
  trows?: { c: string[] }[];
  titleInTable?: boolean;   // 제목을 표 맨 위 칸 안에 넣음(아니면 표 위에)
  col?: 1 | 2;        // 2단 면에서 왼쪽(1, 기본)/오른쪽(2) 단
  imageUrl?: string;  // 그림 칸의 그림 · 22 디자인 "글" 칸 아래 그림(로고 등)
  size?: PjImageSize; // 그림 칸 높이
  pair?: boolean;     // 1단 면에서 바로 다음 칸과 나란히(왼쪽 | 오른쪽)
  qTitle?: string;    // 설교 요약 아래 질문 상자 제목
}

export interface PjPage { columns: 1 | 2; blocks: PjBlock[] }

// 디자인 테마(themes.ts). "modern"은 예전 저장값 — 화면에선 02 모던 네이비로 보임
export type PjTemplate = "classic" | "modern" | "navy" | "minimal" | "arch" | "charcoal" | "stripe" | "photo" | "table" | "picture";

export interface PaperJubo {
  template: PjTemplate;
  color: string;
  pages: PjPage[]; // 항상 4개: [1면 표지, 2면, 3면, 4면 뒷면]
  updatedAt?: number;
}

export const PAGE_NAMES = ["1면 (표지)", "2면 (안쪽 왼쪽)", "3면 (안쪽 오른쪽)", "4면 (뒷면)"];
export const BLOCK_LABELS: Record<PjBlockType, string> = {
  cover: "표지", list: "목록", order: "예배 순서(점선)", kv: "항목 : 내용", text: "글", table: "표", heading: "큰 제목",
  image: "그림", summary: "설교 요약",
};

let seq = 0;
export const newId = () => `b${Date.now().toString(36)}${(seq++).toString(36)}`;

export function emptyBlock(type: PjBlockType): PjBlock {
  const id = newId();
  switch (type) {
    case "cover": return { id, type, title: "표지", cover: emptyCover() };
    case "list": return { id, type, title: "제목", marker: "number", items: [""] };
    case "order": return { id, type, title: "예배", subtitle: "", note: "", rows: [{ label: "", value: "" }] };
    case "kv": return { id, type, title: "제목", rows: [{ label: "", value: "" }] };
    case "text": return { id, type, title: "제목", text: "" };
    case "table": return { id, type, title: "제목", head: ["", ""], trows: [{ c: ["", ""] }] };
    case "heading": return { id, type, title: "큰 제목", subtitle: "" };
    case "image": return { id, type, title: "", imageUrl: "", size: "l" };
    case "summary": return { id, type, title: "설교 제목", subtitle: "", note: "", rows: [{ label: "", value: "" }], text: "", qTitle: "오늘, 나에게 주시는 질문" };
  }
}

export function emptyCover(): PjCover {
  return {
    founded: "", issue: "", date: "", motto: "", slogan: "", verse: "", verseRef: "", lines: [],
    denomination: "", churchName: "", englishName: "", pastor: "", phone: "", address: "", email: "", imageUrl: "", logoUrl: "",
  };
}

export function emptyJubo(churchName = ""): PaperJubo {
  const cover = emptyBlock("cover");
  cover.cover!.churchName = churchName;
  return { template: "classic", color: "#1B3A6B", pages: [
    { columns: 1, blocks: [cover] },
    { columns: 1, blocks: [emptyBlock("order")] },
    { columns: 1, blocks: [emptyBlock("text")] },
    { columns: 1, blocks: [emptyBlock("list")] },
  ] };
}

// 예시 데이터: 스테이온교회 예시 주보(실제 주보 형식을 옮기고 교회 이름·담임목사·비전은 예시로 바꿈)
export function sampleJubo(): PaperJubo {
  const b = (x: Omit<PjBlock, "id">): PjBlock => ({ id: newId(), ...x });
  return {
    template: "classic",
    color: "#1B3A6B",
    pages: [
      // 1면 표지
      { columns: 1, blocks: [b({ type: "cover", title: "표지", cover: {
        founded: "설립 2006. 1. 1.", issue: "제2026-46", date: "2026. 11. 15.",
        motto: "교회비전 : “예배로 하나 되는 교회”", slogan: "“여호와를 기뻐하라!”",
        verse: "또 여호와를 기뻐하라 그가 네 마음의 소원을 이루어 주시리로다", verseRef: "시편37:4",
        lines: ["1. 예배로!", "2. 말씀과 기도로!", "3. 섬김과 헌신으로!", "4. 복음전도로!"],
        denomination: "대한예수교장로회(고신)", churchName: "스테이온교회", englishName: "STAYON CHURCH",
        pastor: "담임목사 : 스테이온 목사", phone: "교회 311-6979  010-5701-0406",
        address: "대구광역시 북구 매전로 73 휴먼시아1단지", email: "cws0406@hanmail.net", imageUrl: "",
      } })] },
      // 2면: 예배 순서
      { columns: 2, blocks: [
        b({ type: "order", title: "주일축제예배", subtitle: "오전 11:00", note: "인도 : 스테이온 목사", rows: [
          { label: "* 입례송", value: "다같이" }, { label: "* 예배로의 부름", value: "다같이" }, { label: "* 기원", value: "인도자" },
          { label: "신앙고백", value: "사도신경" }, { label: "찬송 26장 589장", value: "다같이" }, { label: "기도", value: "최원직 집사" },
          { label: "성경봉독 요3:14-17", value: "인도자" }, { label: "특송", value: "셀" }, { label: "말씀선포 『쳐다보면 살리라!』", value: "스테이온 목사" },
          { label: "찬송 588장", value: "다같이" }, { label: "봉헌", value: "다같이" }, { label: "봉헌 및 목회기도", value: "스테이온 목사" },
          { label: "광고", value: "인도자" }, { label: "* 찬송 635장", value: "다같이" }, { label: "* 축도", value: "스테이온 목사" },
        ] }),
        b({ type: "order", col: 2, title: "주일오후경배와찬양", subtitle: "오후 2:00", note: "인도 : 스테이온 목사", rows: [
          { label: "경배와 찬양", value: "다같이" }, { label: "통성기도", value: "다같이" }, { label: "성경봉독 사46:11", value: "인도자" },
          { label: "말씀선포 『내가 시행하리라!』", value: "최기수 목사" }, { label: "찬송 438장", value: "다같이" }, { label: "축도", value: "스테이온 목사" },
        ] }),
        b({ type: "order", col: 2, title: "수요부흥예배", subtitle: "오후 7:30", note: "인도 : 최유라 전도사", rows: [
          { label: "찬송", value: "179장 365장" }, { label: "성경본문", value: "고후12:7-10" }, { label: "말씀선포", value: "『약할 때 강함 되시는!』" },
        ] }),
        b({ type: "text", col: 2, title: "새벽영성기도회 · 금요기도회", text: "새벽영성기도회 오전 5:30 (인도 : 스테이온 목사)\n금요회복과치유기도회 오후 8:30\n*** 금요기도회 후 토요새벽기도회는 모이지 않습니다!" }),
      ] },
      // 3면: 1분 명상 · 기도제목 · 섬김이
      { columns: 1, blocks: [
        b({ type: "text", title: "1분 명상", subtitle: "“감사…과!”", text: "아침 식탁에서 정말 맛있는 사과를 먹었습니다. “사과가 이렇게 맛있다니” 하다가 옆의 대봉감이 눈에 들어와 나란히 놓고 찰칵 사진을 찍으며 “감사…과” 말했더니 남편이 딱 알아듣고 킥킥 웃었습니다. 듣고 보니 모두 선물로 받은 것입니다. 감사하지 않으면 기쁨이 썩습니다. 이 아삭한 기쁨을 오래 간직하고 싶습니다. (정신실)" }),
        b({ type: "list", title: "교회를 위한 기도제목", marker: "number", items: [
          "담임목사의 영성과 목회를 위하여", "스테이온교회가 전도와 선교의 복음전파와 이웃을 섬기는 사명을 잘 감당하게 하소서!",
          "스테이온교회에 성령의 강력한 기름 부으심의 은혜를 허락하소서!", "문화교실과 전도활동을 통한 전도의 열매가 있게 하소서!",
          "성도들 마다 복음의 능력, 성령의 능력을 체험케 하소서!", "일꾼을 보내어 주소서",
        ] }),
        b({ type: "kv", title: "교회 섬김이", rows: [
          { label: "목사", value: "스테이온 목사 010-5701-0406" }, { label: "반주자", value: "최예은" }, { label: "차량봉사", value: "최예진" },
        ] }),
        b({ type: "kv", title: "성경읽기 · 가정예배", rows: [
          { label: "성경읽기 목표", value: "50독(전교인) / 현재 18독" }, { label: "가정예배 찬송", value: "379장" }, { label: "가정예배 성경", value: "요3:14-17" },
        ] }),
      ] },
      // 4면 뒷면: 교회소식 · 예물 · 이달의 행사 · 프로그램
      { columns: 2, blocks: [
        b({ type: "list", title: "교회소식", marker: "number", items: [
          "스테이온교회를 찾아 주신 모든 분들을 진심으로 환영합니다. 등록하시고 예배 후에 목사님을 꼭 만나고 돌아가시기 바랍니다.",
          "전도 : 목요전도를 하고 있습니다. 각자의 자리에서 전도해 주시고 기도해 주세요.",
          "다니엘기도회 : 1일부터 21일(토)까지 다니엘기도회로 모입니다. (저녁 8:00)",
          "추수감사주일 : 오늘은 추수감사주일과 총동원전도주일입니다.",
          "성찬식 : 다음 주일에는 성찬식이 있습니다. 거룩함과 기도로 준비해 주시기 바랍니다.",
        ] }),
        b({ type: "kv", title: "향기로운 예물", rows: [
          { label: "십일조", value: "스테이온 목사" }, { label: "감사헌금", value: "박미숙 조병곤(최태숙) 조정제 최원직(김관선)" },
          { label: "주일헌금", value: "류로미 박미숙 박혜정 조병곤(최태숙)" }, { label: "선교헌금", value: "스테이온 목사" },
        ] }),
        b({ type: "list", col: 2, title: "이 달의 행사", marker: "none", items: [
          "11월 01일 전도회월례회 다니엘기도회", "11월 15일 추수감사주일 총동원전도주일", "11월 27일 총동원금요기도회",
        ] }),
        b({ type: "list", col: 2, title: "PROGRAM GUIDE", marker: "bullet", items: [
          "양육반 : 열린모임 · 새가족반(4주) · 양육의기쁨", "사역반 : 제자훈련 · 중보기도학교 · 군사훈련 · 재생산훈련", "전도특공대 · 중보기도특공대",
        ] }),
        b({ type: "list", col: 2, title: "함께 기도해요", marker: "bullet", items: [
          "모든민족선교회(조선족선교회)", "김주오 선교사", "김지영 선교사", "부산한샘교회", "천안주안교회", "컴패션(필리핀)",
        ] }),
      ] },
    ],
  };
}

// 21 표 정리형 디자인 예시(2026-11-27): 표 위주로 정리한 실제 교회 주보 형식을 옮기고 이름은 스테이온교회·스테이온 목사로 바꿈
export function sampleJuboTable(): PaperJubo {
  const b = (x: Omit<PjBlock, "id">): PjBlock => ({ id: newId(), ...x });
  const r = (...c: string[]) => ({ c });
  return {
    template: "table",
    color: "#1A1A1A",
    pages: [
      // 1면 표지: 교단 · 교회 이름 · 표지 그림 · 이달 주제 · 예배 시간 · 헌금 계좌 · 주소
      { columns: 1, blocks: [b({ type: "cover", title: "표지", cover: {
        founded: "", issue: "", date: "2026. 6월 주일 오전 11시 예배",
        motto: "베드로에게 임한 사랑", slogan: "", verse: "", verseRef: "",
        lines: ["온라인 헌금 | 농협 000-0000-0000-00 (예금주 : 스테이온교회)"],
        denomination: "대한예수교장로회", churchName: "스테이온교회", englishName: "STAYON CHURCH",
        pastor: "담임 : 스테이온 목사", phone: "", address: "대구광역시 북구 매전로 73 스테이온교회", email: "", imageUrl: "",
      } })] },
      // 2면: 예배 순서 · 성경 통독 묵상 방법
      { columns: 1, blocks: [
        b({ type: "heading", title: "예배 순서", subtitle: "스테이온교회" }),
        b({ type: "order", title: "예배순서", subtitle: "사회자 : 스테이온 목사", rows: [
          { label: "묵도", value: "다같이" }, { label: "찬양", value: "다같이" }, { label: "사도신경", value: "다같이" },
          { label: "대표기도", value: "기도자" }, { label: "광고", value: "사회자" }, { label: "헌금", value: "다같이" },
          { label: "성경봉독", value: "사회자" }, { label: "설교", value: "스테이온 목사" }, { label: "축도", value: "스테이온 목사" },
        ] }),
        b({ type: "text", title: "성경 통독 묵상 방법", text: "먼저 하루 성경 통독 분량 중 은혜 받은 부분을 택합니다.\n그리고 다음 방법을 따라 묵상하십시오.\n\n1. 인간은 성경 속에서 어떻게 하고 있는가?\n2. 하나님은 어떤 분이신가?\n3. 나는 어떻게 할 것인가?" }),
      ] },
      // 3면: 이달 설교 표 · 말씀 암송표
      { columns: 1, blocks: [
        b({ type: "heading", title: "6월 주제 - 베드로에게 임한 사랑" }),
        b({ type: "table", title: "설교", head: ["주차", "주제", "본문"], trows: [
          r("1", "꿈꾸며 찾아오신 예수님", "누가복음 5:5-11"), r("2", "바로 지금 계시는 예수님", "마태복음 16:21-28"),
          r("3", "버린 대접을 이긴 예수님", "마가복음 14:66-72"), r("4", "끝까지 부르신 예수님", "요한복음 21:15-19"),
        ] }),
        b({ type: "table", title: "말씀 암송표", head: ["신론", "우리는 말씀을 통해 하나님을 알게 되고 그분을 경외하게 됩니다."], trows: [
          r("1주차", "<유일하신 여호와 하나님>\n이스라엘아 들으라 우리 하나님 여호와는 오직 유일한 여호와이시니\n(신명기 6:4-5)"),
          r("2주차", "<영원하시며 본질적인 말씀이신 성자 하나님>\n태초에 말씀이 계시니라 이 말씀이 하나님과 함께 계셨으니\n(요한복음 1:1-3)"),
          r("3주차", "<성령님께서 연합한 교회>\n주 예수 그리스도의 은혜와 하나님의 사랑과 성령의 교통하심이 너희 무리와 함께 있을지어다\n(고린도후서 13:13)"),
          r("4주차", "<하나님의 지혜의 풍성함>\n깊도다 하나님의 지혜와 지식의 풍성함이여\n(로마서 11:33)"),
        ] }),
      ] },
      // 4면 뒷면: 광고 · 성경통독표 · 예배 및 모임 안내 · 올해 표어
      { columns: 1, blocks: [
        b({ type: "table", title: "6월 광고", titleInTable: true, head: [], trows: [
          r("1", "6월의 주제는 「베드로에게 임한 사랑」입니다."),
          r("2", "조직 신학에 근거한 새로운 암송 구절을 시행합니다."),
          r("3", "6월 첫 달간 '나'에게 오신 예수님을 발견합시다."),
        ] }),
        b({ type: "table", title: "성경통독", subtitle: "에스겔, 다니엘, 호세아, 요엘, 아모스, 오바댜, 요나, 미가, 나훔, 하박국, 스바냐, 학개, 스가랴", titleInTable: true,
          head: ["6월", "주일", "월", "화", "수", "목", "금", "토"], trows: [
          r("7-13", "겔37-39", "40-42", "43-45", "46-48", "단1-3", "4-6", "7-9"),
          r("14-20", "10-12", "호1-3", "4-6", "7-9", "10-12", "13-14", "욜1-3"),
          r("21-27", "암1-3", "4-6", "7-9", "옵1", "욘1-4", "미1-3", "4-7"),
          r("28-4", "나1-3", "합1-3", "습1-3", "학1-2", "슥1-3", "4-6", "7-9"),
        ] }),
        b({ type: "kv", title: "예배 및 모임 안내", rows: [
          { label: "주일 예배", value: "오전 11:30" }, { label: "어린이 예배", value: "오전 10:20" },
          { label: "새벽 기도회", value: "오전 5:30" }, { label: "금요 기도회", value: "오후 8:00" },
        ] }),
        b({ type: "text", title: "2026년 표어", text: "예배를 통해 하나님을 만나\n삶의 방향이 새로워지는 성도" }),
      ] },
    ],
  };
}

// 22 그림 · 설교요약형 예시(2026-12-03): 한 교회의 실제 4면 주보 형식(표지 그림 · 예배 순서 · 교회 소식 상자 · 설교 요약 · 뒷면 큰 그림 · 표어 · 예배 안내)을
// 옮기고 이름은 스테이온교회·스테이온 목사로 바꿈. 그림(표지 · 뒷면)과 로고는 비워 둠 → 교회가 올림
export function sampleJuboPicture(): PaperJubo {
  const b = (x: Omit<PjBlock, "id">): PjBlock => ({ id: newId(), ...x });
  return {
    template: "picture",
    color: "#1A1A1A",
    pages: [
      { columns: 1, blocks: [b({ type: "cover", title: "표지", cover: {
        founded: "", issue: "", date: "2026. 11. 08 주일 오전 11시 예배",
        motto: "비참함 속에 감추어진 하나님의 뜻", slogan: "", verse: "", verseRef: "",
        lines: ["온라인 헌금 | 농협 000-0000-0000-00 (예금주: 스테이온교회)"],
        denomination: "대한예수교장로회", churchName: "스테이온교회", englishName: "STAYON CHURCH",
        pastor: "", phone: "", address: "대구광역시 북구 매전로 73, 2층 | 스테이온교회", email: "", imageUrl: "", logoUrl: "",
      } })] },
      { columns: 1, blocks: [
        b({ type: "heading", title: "예배 순서", subtitle: "스테이온교회" }),
        b({ type: "order", title: "예배순서", subtitle: "사회자 – 스테이온 목사", rows: [
          { label: "묵도", value: "다같이" }, { label: "찬양", value: "다같이" }, { label: "사도신경", value: "다같이" },
          { label: "대표기도", value: "기도자" }, { label: "광고", value: "사회자" }, { label: "헌금", value: "다같이" },
          { label: "성경봉독 · 다니엘 1:1-9", value: "사회자" }, { label: "설교 · 비참함 속에 감추어진 하나님의 뜻", value: "담임 목사" }, { label: "축도", value: "담임 목사" },
        ] }),
        b({ type: "list", title: "스테이온교회 소식", marker: "number", items: [
          "교회의 온전한 세움을 위한 당회 조직을 위해 기도합니다.",
          "금일 예배 후 공동의회가 있습니다.",
          "성도의 교제와 섬김을 위해 함께 기도해 주세요.",
          "공동의회 이후 피택자는 임시 당회장과 면담합니다.",
          "다음 주 대표기도 : 홍길동 집사",
          "점심 식사 : 남선교회, 다음 주 : 여전도회",
        ] }),
      ] },
      { columns: 1, blocks: [
        b({ type: "summary", title: "하나님의 뜻", subtitle: "비참함 속에 감추어진", note: "다니엘 1:1-9", qTitle: "오늘, 나에게 주시는 질문", rows: [
          { label: "비참한 현실", value: "다니엘과 세 친구는 조국의 멸망, 포로의 삶, 환관의 수치, 이름의 변경까지 모든 것이 절망 처럼 보이는 상황에 놓였습니다." },
          { label: "변하지 않은 선택", value: "그러나 다니엘은 그 땅에서도 하나님의 편에 서기로 마음을 정했습니다. (단 1:8)" },
          { label: "비참함이 아닌 하나님의 사명", value: "하나님은 다니엘과 세 친구를 바벨론의 심장부로 보내셔서, 그들을 통해 하나님의 뜻을 이루셨습니다." },
          { label: "오늘 우리에게 주시는 말씀", value: "이 말씀은 다니엘만의 이야기가 아니라 오늘 우리에게도 주시는 말씀입니다." },
          { label: "반드시 기억할 약속", value: "하나님이 우리에게 허락하시는 아픔은 하나님이 주실 회복의 약속과 함께 공존합니다." },
        ], text: "나는 지금 내 아픔만 바라보고 있는가, 아니면 그 자리에서도 회복을 위해 일하시는 하나님을 바라보고 있는가?" }),
      ] },
      { columns: 1, blocks: [
        b({ type: "image", title: "", imageUrl: "", size: "xl" }),
        b({ type: "text", title: "2026년 표어", text: "예배를 통해 하나님을 만나\n삶의 방향이 새로워지는 성도", imageUrl: "", pair: true }),
        b({ type: "kv", title: "예배 및 모임 안내", rows: [
          { label: "주일 예배", value: "오전 11:00" }, { label: "어린이 예배", value: "오전 10:20" }, { label: "새벽 기도회", value: "오전 5:30" },
          { label: "금요 기도회", value: "오후 8:00" }, { label: "신앙 상담", value: "주중 10 - 15" },
        ] }),
      ] },
    ],
  };
}

// 디자인마다 따로 있는 예시 내용(없으면 기본 예시)
export function sampleFor(template: string): PaperJubo {
  return template === "table" ? sampleJuboTable() : template === "picture" ? sampleJuboPicture() : sampleJubo();
}
/** 따로 만든 예시가 있는 디자인 */
export const HAS_OWN_SAMPLE = ["table", "picture"];
