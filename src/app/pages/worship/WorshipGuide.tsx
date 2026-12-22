// 콘티온 웹 사용법(2026-12-22) — 소개 주소 /guide(누구나) 와 콘티온 웹 /app/manual(로그인) 이 같은 내용을 씀
//  · 그림은 웹 화면을 단순하게 다시 그린 것(사진 아님). 누를 곳은 파란 테두리 + "여기"
//  · 글 속 [버튼 이름] 은 실제 웹 화면의 버튼 글자와 같게 — 웹 화면 글자를 바꾸면 여기도 같이 고치기
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Home, FileText, CalendarDays, Bell, User, UserPlus, Upload, ArrowRight, ArrowUpDown, Pen, Highlighter, Type, Eraser, Undo2,
  ChevronLeft, ChevronRight, LogIn, Users, ListMusic, PenLine, MonitorPlay, Music,
} from "lucide-react";
import { ClickCursor, MotionStyles } from "./WorshipMotion"; // (2026-12-22) 누를 곳에 마우스가 와서 딸깍

// ── 글: [버튼] 을 버튼 모양 글자로 ──
function Say({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return (
    <span className={className}>
      {parts.map((p, i) => p.startsWith("[") && p.endsWith("]")
        ? <b key={i} className="mx-0.5 inline-block rounded-md bg-[#F2F4F6] px-1.5 py-px font-bold text-[#191F28]">{p.slice(1, -1)}</b>
        : <span key={i}>{p}</span>)}
    </span>
  );
}

// ── 그림 조각 ──
// 누를 곳: 파란 테두리 + 위에 "여기"
function Hi({ children, className = "" }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <span className={`relative inline-flex rounded-xl ring-2 ring-[#3182F6] ring-offset-2 ${className}`}>
      <span className="wm-press inline-flex w-full">{children}</span>
      <ClickCursor />
    </span>
  );
}
const MBtn = ({ children, tone = "gray", className = "" }: { children: ReactNode; tone?: "gray" | "dark" | "kakao" | "white" | "blue"; className?: string }) => (
  <span className={`inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-3 text-[12px] font-bold ${{
    gray: "bg-[#F2F4F6] text-[#333D4B]", dark: "bg-[#191F28] text-white", kakao: "bg-[#FEE500] text-[#191919]",
    white: "bg-white text-[#333D4B] ring-1 ring-[#E5E8EB]", blue: "bg-[#3182F6] text-white",
  }[tone]} ${className}`}>{children}</span>
);
const MField = ({ label, value }: { label: string; value: string }) => (
  <div>
    <p className="mb-1 text-[10px] font-bold text-[#8B95A1]">{label}</p>
    <div className="flex h-8 items-center rounded-lg bg-[#F2F4F6] px-2.5 text-[12px] text-[#191F28]">{value}</div>
  </div>
);
// 악보 한 장(가짜): 코드 글자 + 줄
function MSheet({ big = false, keyName = "G" }: { big?: boolean; keyName?: string }) {
  const chords = keyName === "G" ? ["G", "D/F#", "Em", "C", "G", "D"] : ["A", "E/G#", "F#m", "D", "A", "E"];
  return (
    <div className={`rounded-lg bg-white ring-1 ring-[#E5E8EB] ${big ? "p-4" : "p-2.5"}`}>
      <p className={`font-extrabold text-[#191F28] ${big ? "text-[13px]" : "text-[10px]"}`}>주 하나님 지으신 모든 세계</p>
      {[0, 1, 2].map((r) => (
        <div key={r} className={big ? "mt-3" : "mt-1.5"}>
          <div className={`flex gap-3 font-bold text-[#1B64DA] ${big ? "text-[11px]" : "text-[8px]"}`}>{chords.slice(r * 2, r * 2 + 2).map((c, i) => <span key={i} className="w-10">{c}</span>)}</div>
          <div className="mt-0.5 h-px bg-[#D1D6DB]" /><div className="mt-1 h-px bg-[#D1D6DB]" /><div className="mt-1 h-px bg-[#D1D6DB]" />
        </div>
      ))}
    </div>
  );
}

// 웹 화면 틀: 위 주소줄 + (넓은 화면처럼) 왼쪽 메뉴
const MENU = [
  { label: "홈", icon: Home }, { label: "보관함", icon: FileText }, { label: "예배 일정", icon: CalendarDays },
  { label: "알림", icon: Bell }, { label: "내 정보", icon: User }, { label: "팀원 초대하기", icon: UserPlus },
];
function Frame({ children, menu = true, on = "홈", menuHi, phone = false }: { children: ReactNode; menu?: boolean; on?: string; menuHi?: string; phone?: boolean }) {
  if (phone) {
    return (
      <div className="mx-auto w-[220px] rounded-[28px] bg-[#191F28] p-2 shadow-[0_4px_12px_rgba(15,23,42,0.12)]">
        <div className="min-h-[300px] overflow-hidden rounded-[22px] bg-[#F9FAFB] p-4">{children}</div>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08),0_4px_12px_rgba(15,23,42,0.05)]">
      <div className="flex min-h-[230px]">
        {menu && (
          <div className={`w-[118px] shrink-0 border-r border-[#F2F4F6] px-2 py-3 ${menuHi ? "" : "hidden sm:block"}`}>{/* (2026-12-22) 휴대폰에선 그림 속 메뉴를 숨겨 내용이 안 잘리게(메뉴를 가리키는 단계만 보임) */}
            <p className="px-2 text-[11px] font-extrabold">콘티온</p>
            <div className="mt-2 space-y-1">
              {MENU.map(({ label, icon: Icon }) => {
                const item = (
                  <span className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold ${on === label ? "bg-[#F2F4F6] text-[#191F28]" : "text-[#8B95A1]"}`}>
                    <Icon className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{label}</span>
                  </span>
                );
                return <div key={label} className={menuHi === label ? "pt-6" : ""}>{menuHi === label ? <Hi className="w-full">{item}</Hi> : item}</div>;
              })}
            </div>
          </div>
        )}
        <div className="min-w-0 flex-1 bg-[#F9FAFB] p-4">{children}</div>
      </div>
    </div>
  );
}
const Title = ({ children }: { children: ReactNode }) => <p className="text-[14px] font-extrabold text-[#191F28]">{children}</p>;
const Tile = ({ icon, label }: { icon: ReactNode; label: string }) => (
  <span className="flex h-16 w-full flex-col items-center justify-center gap-1 rounded-xl bg-white text-[11px] font-bold text-[#333D4B] ring-1 ring-[#F2F4F6]">{icon}{label}</span>
);
function HomeTiles({ hi }: { hi?: string }) {
  const tiles = [
    { label: "악보 올리기", icon: <Upload className="h-4 w-4" /> }, { label: "같이 넘기기", icon: <ArrowRight className="h-4 w-4" /> },
    { label: "팀원 부르기", icon: <UserPlus className="h-4 w-4" /> }, { label: "보관함", icon: <FileText className="h-4 w-4" /> },
  ];
  return (
    <div className="mt-3 grid grid-cols-4 gap-2 pt-6">
      {tiles.map((t) => <div key={t.label}>{hi === t.label ? <Hi className="w-full"><Tile {...t} /></Hi> : <Tile {...t} />}</div>)}
    </div>
  );
}
// 함께 넘기기 띠(인도자 · 팀원)
const LiveLeader = ({ hi }: { hi?: "end" | "ink" }) => (
  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#191F28] px-3 py-2 text-[11px] font-bold text-white">
    <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#34C759]" />따라오는 중 3명</span>
    <span className="ml-auto flex items-center gap-1 pt-0">
      <span className="text-white/60">팀에 보이는 필기</span>
      {hi === "ink"
        ? <Hi><span className="flex rounded-md bg-white/15 p-0.5"><span className="rounded bg-white px-1.5 py-0.5 text-[#191F28]">팀원 모두</span><span className="px-1.5 py-0.5">인도자만</span></span></Hi>
        : <span className="flex rounded-md bg-white/15 p-0.5"><span className="rounded bg-white px-1.5 py-0.5 text-[#191F28]">팀원 모두</span><span className="px-1.5 py-0.5">인도자만</span></span>}
    </span>
    {hi === "end" ? <Hi><span className="rounded-md bg-[#F04452] px-2 py-1">연습 끝내기</span></Hi> : <span className="rounded-md bg-white/15 px-2 py-1">연습 끝내기</span>}
  </div>
);

// ── 내용 ──
type Step = { text: string; tip?: string; screen: ReactNode };
type Topic = { key: string; title: string; sub: string; who: "누구나" | "인도자"; icon: typeof Home; color: string; steps: Step[] };

export const GUIDE: Topic[] = [
  {
    key: "start", title: "처음 시작하기", sub: "로그인하고 팀에 들어가요", who: "누구나", icon: LogIn, color: "#3182F6",
    steps: [
      {
        text: "[카카오로 시작하기]나 [Google로 시작하기]를 누르면 바로 들어와요.",
        tip: "이메일로 가입해도 돼요. 앱과 같은 계정이라 폰에서도 그대로 보여요.",
        screen: (
          <Frame menu={false}>
            <div className="mx-auto max-w-[260px] pt-1">
              <Title>로그인</Title>
              <div className="mt-3 space-y-2"><MField label="이메일" value="" /><MBtn tone="dark" className="w-full">로그인</MBtn></div>
              <p className="my-2 text-center text-[10px] text-[#8B95A1]">또는</p>
              <div className="pt-5"><Hi className="w-full"><span className="flex w-full flex-col gap-1.5 p-0.5"><MBtn tone="kakao" className="w-full">카카오로 시작하기</MBtn><MBtn tone="white" className="w-full">Google로 시작하기</MBtn></span></Hi></div>
            </div>
          </Frame>
        ),
      },
      {
        text: "인도자라면 팀 이름과 교회 이름을 넣고 [팀 만들기]를 눌러요.",
        tip: "팀을 만든 사람이 인도자가 돼요.",
        screen: (
          <Frame menu={false}>
            <div className="mx-auto max-w-[260px]">
              <Title>어떤 팀을 만들까요?</Title>
              <div className="mt-3 space-y-2"><MField label="팀 이름" value="청년부 찬양팀" /><MField label="교회 이름" value="스테이온교회" /></div>
              <div className="mt-3 pt-6"><Hi className="w-full"><MBtn tone="dark" className="w-full">팀 만들기</MBtn></Hi></div>
            </div>
          </Frame>
        ),
      },
      {
        text: "팀원이라면 인도자에게 받은 초대 코드를 넣고 [들어가기]를 눌러요.",
        tip: "카카오톡으로 받은 초대 링크를 누르면 코드 없이 바로 들어가요.",
        screen: (
          <Frame menu={false}>
            <div className="mx-auto max-w-[260px]">
              <Title>초대 코드가 있어요</Title>
              <div className="mt-3 flex items-end gap-2 pt-6">
                <div className="flex-1"><MField label="초대 코드" value="K7Q2MX" /></div>
                <Hi><MBtn tone="dark">들어가기</MBtn></Hi>
              </div>
            </div>
          </Frame>
        ),
      },
    ],
  },
  {
    key: "invite", title: "팀원 부르기", sub: "카카오톡으로 팀원을 초대해요", who: "인도자", icon: UserPlus, color: "#FFB800",
    steps: [
      {
        text: "왼쪽 메뉴에서 [팀원 초대하기]를 눌러요.",
        tip: "휴대폰에서는 아래쪽 [초대]예요. 홈의 [팀원 부르기]도 같아요.",
        screen: <Frame menuHi="팀원 초대하기"><Title>안녕하세요</Title><HomeTiles /></Frame>,
      },
      {
        text: "[카카오톡으로 초대하기]를 눌러요.",
        tip: "PC에서는 초대 글이 복사돼요. 카카오톡 대화방에 붙여넣기(Ctrl+V)만 하면 끝!",
        screen: (
          <Frame on="팀원 초대하기">
            <Title>팀원 초대하기</Title>
            <div className="mt-3 pt-6"><Hi className="w-full"><MBtn tone="kakao" className="h-10 w-full text-[13px]">카카오톡으로 초대하기</MBtn></Hi></div>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-white p-2.5 ring-1 ring-[#F2F4F6]">
              <span className="text-[10px] font-bold text-[#8B95A1]">초대 코드</span><span className="font-mono text-[13px] font-extrabold tracking-widest">K7Q2MX</span>
              <span className="ml-auto flex gap-1"><MBtn>코드 복사</MBtn><MBtn>링크 복사</MBtn></span>
            </div>
          </Frame>
        ),
      },
      {
        text: "팀원은 받은 링크를 누르고 [팀에 들어가기]만 누르면 돼요.",
        screen: (
          <Frame phone>
            <p className="pt-6 text-center text-[16px] font-extrabold">환영합니다</p>
            <p className="mt-1 text-center text-[13px] font-bold">청년부 찬양팀</p>
            <p className="text-center text-[10px] text-[#8B95A1]">스테이온교회 · 4명</p>
            <div className="mt-10 pt-6"><Hi className="w-full"><MBtn tone="dark" className="h-10 w-full">팀에 들어가기</MBtn></Hi></div>
          </Frame>
        ),
      },
    ],
  },
  {
    key: "chord", title: "악보 올리고 키 바꾸기", sub: "악보 사진을 원하는 키로 바꿔요", who: "누구나", icon: ArrowUpDown, color: "#00C471",
    steps: [
      { text: "홈에서 [악보 올리기]를 눌러요.", screen: <Frame><Title>안녕하세요</Title><HomeTiles hi="악보 올리기" /></Frame> },
      {
        text: "악보 사진을 끌어다 놓거나 [파일 고르기]를 눌러요.",
        tip: "사진(jpg · png)을 올릴 수 있어요. 밝은 곳에서 반듯하게 찍은 악보가 잘 읽혀요.",
        screen: (
          <Frame>
            <Title>바꿀 악보를 올려 주세요</Title>
            <div className="mt-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D1D6DB] bg-white py-6">
              <Upload className="h-6 w-6 text-[#8B95A1]" />
              <p className="mt-1.5 text-[11px] font-bold text-[#4E5968]">악보를 여기에 끌어다 놓으세요</p>
              <div className="mt-3 pt-6"><Hi><MBtn tone="dark">파일 고르기</MBtn></Hi></div>
            </div>
          </Frame>
        ),
      },
      {
        text: "[키 바꾸기]를 누르면 AI가 악보의 코드를 찾아요. 10초쯤 기다려요.",
        tip: "키를 안 바꾸고 보관만 하려면 [이대로 저장]을 눌러요.",
        screen: (
          <Frame>
            <Title>키를 바꿀 건가요?</Title>
            <div className="mt-3 flex gap-3"><div className="w-[42%]"><MSheet /></div>
              <div className="flex-1 space-y-2"><MField label="곡 이름" value="주 하나님 지으신 모든 세계" />
                <div className="flex gap-1.5 pt-6"><MBtn>이대로 저장</MBtn><Hi><MBtn tone="dark">키 바꾸기</MBtn></Hi></div>
              </div>
            </div>
          </Frame>
        ),
      },
      {
        text: "바꿀 키를 고르고 [보관함에 저장]을 누르면 끝!",
        tip: "저장한 악보는 [보관함]에 있어요. 콘티에 넣을 때도 여기서 골라요.",
        screen: (
          <Frame>
            <Title>몇 키로 바꿀까요?</Title>
            <div className="mt-3 grid grid-cols-7 gap-1 pt-6">
              {["C", "D", "E", "F", "G", "A", "B"].map((k) => k === "A"
                ? <span key={k} className="flex h-8 items-center justify-center rounded-lg bg-[#191F28] text-[12px] font-extrabold text-white">{k}</span>
                : <span key={k} className="flex h-8 items-center justify-center rounded-lg bg-white text-[12px] font-bold ring-1 ring-[#F2F4F6]">{k}</span>)}
            </div>
            <p className="mt-2 text-[10px] text-[#8B95A1]">원래 키 G → 바꿀 키 A</p>
            <div className="mt-2 flex justify-end pt-6"><Hi><MBtn tone="dark">보관함에 저장</MBtn></Hi></div>
          </Frame>
        ),
      },
    ],
  },
  {
    key: "setlist", title: "콘티 만들기", sub: "이번 주 부를 곡을 넣어요", who: "인도자", icon: ListMusic, color: "#8B5CF6",
    steps: [
      {
        text: "홈에서 [+ 콘티 만들기]를 눌러요.",
        screen: (
          <Frame>
            <div className="rounded-xl bg-white p-4 text-center ring-1 ring-[#F2F4F6]">
              <p className="text-[12px] font-bold text-[#8B95A1]">이번 주 콘티</p>
              <p className="mt-1 text-[14px] font-extrabold">아직 이번 주 콘티가 없어요</p>
              <p className="text-[10px] text-[#8B95A1]">콘티를 만들면 팀원들에게 바로 보여요</p>
              <div className="mt-3 pt-6"><Hi><MBtn tone="dark">+ 콘티 만들기</MBtn></Hi></div>
            </div>
          </Frame>
        ),
      },
      {
        text: "예배 이름, 날짜, 시간을 넣어요.",
        screen: (
          <Frame>
            <Title>새 콘티 만들기</Title>
            <div className="mt-3 pt-6"><Hi className="w-full"><div className="w-full space-y-2 rounded-xl bg-white p-2.5">
              <MField label="예배 이름" value="주일 2부 예배" />
              <div className="grid grid-cols-2 gap-2"><MField label="날짜" value="12월 28일 (일)" /><MField label="시간" value="오전 11:00" /></div>
            </div></Hi></div>
          </Frame>
        ),
      },
      {
        text: "곡 제목을 쓰면 보관함 악보가 나와요. 눌러서 넣어요.",
        tip: "악보가 없는 곡은 [제목으로 넣기]. 곡마다 키와 송폼(1절 · 후렴 …)도 고를 수 있어요.",
        screen: (
          <Frame>
            <Title>곡 넣기</Title>
            <div className="mt-3 flex gap-1.5"><div className="flex h-8 flex-1 items-center rounded-lg bg-white px-2.5 text-[12px] ring-1 ring-[#E5E8EB]">주 하나님</div><MBtn>제목으로 넣기</MBtn></div>
            <div className="mt-2 pt-6"><Hi className="w-full"><span className="flex w-full items-center justify-between rounded-lg bg-white px-3 py-2 text-[12px] ring-1 ring-[#E5E8EB]"><span>주 하나님 지으신 모든 세계</span><b className="text-[#1B64DA]">G · 악보</b></span></Hi></div>
          </Frame>
        ),
      },
      {
        text: "[저장하기]를 누르고, [팀원 ○명에게 알리기]를 누르면 팀원 폰으로 알림이 가요.",
        tip: "알림을 나중에 보내고 싶으면 [나중에 알릴게요].",
        screen: (
          <Frame>
            <div className="mx-auto max-w-[260px] rounded-2xl bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.12)]">
              <p className="text-[13px] font-extrabold">콘티를 저장했어요!<br />팀원들에게 알려줄까요?</p>
              <div className="mt-3 pt-6"><Hi className="w-full"><MBtn tone="dark" className="h-10 w-full">팀원 4명에게 알리기</MBtn></Hi></div>
              <p className="mt-2 text-center text-[11px] font-semibold text-[#4E5968]">나중에 알릴게요</p>
            </div>
          </Frame>
        ),
      },
    ],
  },
  {
    key: "live", title: "함께 넘기기", sub: "인도자가 넘기면 팀원 악보도 넘어가요", who: "누구나", icon: Users, color: "#F04452",
    steps: [
      {
        text: "인도자와 팀원 모두 홈에서 [같이 넘기기]를 눌러요.",
        tip: "이번 주 콘티 화면의 [함께 넘기기]도 같아요.",
        screen: <Frame><Title>안녕하세요</Title><HomeTiles hi="같이 넘기기" /></Frame>,
      },
      {
        text: "인도자가 다음 곡으로 넘기면 팀원 화면도 저절로 같이 넘어가요.",
        screen: (
          <Frame menu={false}>
            <LiveLeader />
            <div className="mt-2 flex items-center justify-between pt-6">
              <p className="text-[12px] font-extrabold">1. 주 하나님 지으신 모든 세계 · G키</p>
              <Hi label="넘기기"><span className="flex items-center gap-0.5 rounded-lg bg-white px-2 py-1 text-[12px] font-bold ring-1 ring-[#E5E8EB]"><ChevronLeft className="h-3.5 w-3.5" />1 / 4<ChevronRight className="h-3.5 w-3.5" /></span></Hi>
            </div>
            <div className="mt-2"><MSheet /></div>
          </Frame>
        ),
      },
      {
        text: "팀원이 혼자 보고 싶으면 [내가 넘기기], 다시 따라가려면 [인도자 따라 넘기기]를 눌러요.",
        screen: (
          <Frame menu={false}>
            <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[11px] font-bold ring-1 ring-[#F2F4F6]">
              <span className="flex items-center gap-1 text-[#00A661]"><span className="h-1.5 w-1.5 rounded-full bg-[#00C471]" />연결됨</span>
              <span className="ml-auto pt-6"><Hi><span className="flex rounded-lg bg-[#F2F4F6] p-0.5"><span className="rounded-md bg-white px-2 py-1 shadow-sm">인도자 따라 넘기기</span><span className="px-2 py-1 text-[#8B95A1]">내가 넘기기</span></span></Hi></span>
            </div>
            <div className="mt-2"><MSheet /></div>
          </Frame>
        ),
      },
      {
        text: "다 끝나면 인도자가 [연습 끝내기]를 눌러요.",
        screen: <Frame menu={false}><div className="pt-6"><LiveLeader hi="end" /></div><div className="mt-2"><MSheet /></div></Frame>,
      },
    ],
  },
  {
    key: "ink", title: "악보에 필기하기", sub: "악보 위에 펜으로 써요", who: "누구나", icon: PenLine, color: "#FF7A00",
    steps: [
      {
        text: "악보 화면 위쪽에서 펜을 고르고, 마우스로 그어서 써요.",
        tip: "형광펜 · 송폼 글자 · 지우개도 있어요. 잘못 쓰면 되돌리기(Ctrl+Z)를 눌러요.",
        screen: (
          <Frame menu={false}>
            <div className="flex items-center gap-1 pt-6">
              <p className="mr-auto text-[12px] font-extrabold">1. 주 하나님 · G키</p>
              <Hi label="펜"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#191F28] text-white"><Pen className="h-4 w-4" /></span></Hi>
              {[Highlighter, Type, Eraser, Undo2].map((I, i) => <span key={i} className="flex h-8 w-8 items-center justify-center rounded-lg bg-white ring-1 ring-[#F2F4F6]"><I className="h-4 w-4 text-[#4E5968]" /></span>)}
            </div>
            <div className="relative mt-2"><MSheet />
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 60" preserveAspectRatio="none"><path d="M55 30 C 62 22, 70 38, 82 28" stroke="#F04452" strokeWidth="1.2" fill="none" strokeLinecap="round" /></svg>
            </div>
          </Frame>
        ),
      },
      {
        text: "함께 넘기기 중에는 인도자가 필기를 누구 것까지 팀에 보일지 정해요.",
        tip: "[팀원 모두]면 모두의 필기가, [인도자만]이면 인도자 필기만 팀원 화면에 보여요.",
        screen: <Frame menu={false}><div className="pt-6"><LiveLeader hi="ink" /></div><div className="mt-2"><MSheet /></div></Frame>,
      },
    ],
  },
  {
    key: "worship", title: "예배 때 악보 보기", sub: "악보를 크게 보고 키도 바꿔요", who: "누구나", icon: MonitorPlay, color: "#0BA5EC",
    steps: [
      {
        text: "콘티 화면에서 [악보 보기]를 누르면 악보가 크게 열려요.",
        screen: (
          <Frame>
            <Title>주일 2부 예배</Title>
            <div className="mt-2 space-y-1">
              {["주 하나님 지으신 모든 세계", "은혜", "주님의 마음을 가진 자"].map((t, i) => (
                <div key={t} className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-[11px] ring-1 ring-[#F2F4F6]"><span>{i + 1}. {t}</span><b className="text-[#1B64DA]">G키</b></div>
              ))}
            </div>
            <div className="mt-2 pt-6"><Hi className="w-full"><MBtn tone="dark" className="h-9 w-full">악보 보기</MBtn></Hi></div>
          </Frame>
        ),
      },
      {
        text: "위쪽 [G키]를 누르면 그 자리에서 키를 바꿀 수 있어요.",
        tip: "옆의 [< 1 / 4 >]로 다음 곡 · 이전 곡으로 넘겨요.",
        screen: (
          <Frame menu={false}>
            <div className="flex items-center gap-1.5 pt-6">
              <p className="mr-auto text-[12px] font-extrabold">1. 주 하나님 · A키</p>
              <Hi label="키"><span className="flex h-8 items-center rounded-lg bg-[#191F28] px-2.5 text-[12px] font-bold text-white">A키</span></Hi>
              <span className="flex items-center gap-0.5 rounded-lg bg-white px-2 py-1 text-[12px] font-bold ring-1 ring-[#F2F4F6]"><ChevronLeft className="h-3.5 w-3.5" />1 / 4<ChevronRight className="h-3.5 w-3.5" /></span>
            </div>
            <div className="mt-2"><MSheet keyName="A" /></div>
          </Frame>
        ),
      },
      {
        text: "혼자 쓰는 콘티는 [예배 모드]를 켜면 화면 가득 악보만 보여요. 오른쪽을 누르면 다음, 왼쪽을 누르면 이전이에요.",
        tip: "키보드 ← → 로도 넘겨요. 가운데를 누르면 메뉴가 나와요.",
        screen: (
          <Frame menu={false}>
            <div className="relative overflow-hidden rounded-lg bg-[#191F28] p-3">
              <div className="mx-auto w-[70%]"><MSheet big /></div>
              <span className="absolute inset-y-0 left-0 flex w-1/4 items-center justify-center bg-white/10 text-[11px] font-bold text-white"><ChevronLeft className="h-4 w-4" />이전</span>
              <span className="absolute inset-y-0 right-0 flex w-1/4 items-center justify-center bg-[#3182F6]/30 text-[11px] font-bold text-white ring-[3px] ring-inset ring-[#3182F6]">다음<ChevronRight className="h-4 w-4" /></span>
            </div>
          </Frame>
        ),
      },
    ],
  },
];

// ── 화면: 주제 고르기 → 단계 ──
export function GuideBody({ onFinish, initial }: { onFinish?: (key: string) => void; initial?: string }) {
  // (2026-12-22) 왼쪽에 1~7 목록, 누르면 오른쪽에 바로 펼침(화면 안 넘어감). 처음엔 1번이 열려 있음
  const [sel, setSel] = useState<string>(initial && GUIDE.some((g) => g.key === initial) ? initial : GUIDE[0].key);
  const panel = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // 다른 주제를 눌렀을 때 오른쪽 내용 맨 위가 화면 위로 올라가 있으면 거기로(이미 보이면 그대로)
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = panel.current;
    if (el && el.getBoundingClientRect().top < 64) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [sel]);
  const topic = GUIDE.find((g) => g.key === sel) || GUIDE[0];
  const idx = GUIDE.indexOf(topic);
  // (2026-12-22) 넓은 화면: 화면 가운데에 온 단계 글이 "지금 단계" → 오른쪽 그림이 그 단계로
  const [act, setAct] = useState(0);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    setAct(0);
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) setAct(Number((e.target as HTMLElement).dataset.i) || 0); });
    }, { rootMargin: "-45% 0px -45% 0px" });
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [sel]);
  const next = GUIDE[idx + 1];
  // (2026-12-22) 담백하게: 색은 파랑 하나, 이모지 없음, 단계는 번호를 선으로 이은 세로 줄
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
      <MotionStyles />
      {/* 왼쪽: 1 ~ 7 (휴대폰에서는 위쪽에 옆으로 넘기는 줄) */}
      <nav className="min-w-0 lg:sticky lg:top-28 lg:self-start">
        <ol className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
          {GUIDE.map((g, i) => {
            const on = g.key === sel;
            return (
              <li key={g.key} className="shrink-0">
                <button type="button" onClick={() => setSel(g.key)} aria-current={on}
                  className={`flex w-full items-center gap-3 rounded-full px-3 py-2 text-left transition-colors lg:rounded-xl lg:py-2.5 ${on ? "bg-[#E8F3FF]" : "hover:bg-[#F2F4F6]"}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${on ? "bg-[#3182F6] text-white" : "bg-[#E5E8EB] text-[#6B7684]"}`}>{i + 1}</span>
                  <span className={`whitespace-nowrap text-[15px] ${on ? "font-bold text-[#1B64DA]" : "font-semibold text-[#4E5968]"}`}>{g.title}</span>
                  {g.who === "인도자" && <span className="ml-auto hidden shrink-0 text-[11.5px] font-semibold text-[#8B95A1] lg:inline">인도자</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* 오른쪽: 고른 주제의 단계 */}
      <div ref={panel} key={topic.key} className="min-w-0 scroll-mt-28">
        <p className="text-[13px] font-semibold text-[#8B95A1]">{idx + 1} / {GUIDE.length}{topic.who === "인도자" && " · 인도자가 해요"}</p>
        <h3 className="mt-1 text-[24px] font-bold tracking-[-0.02em] text-[#191F28] md:text-[28px]">{topic.title}</h3>
        <p className="mt-1 text-[16px] text-[#6B7684]">{topic.sub}</p>

        {/* 휴대폰 · 좁은 화면: 단계 글 아래 그림(보이면 움직임) */}
        <ol className="mt-7 xl:hidden">
          {topic.steps.map((st, i) => {
            const last = i === topic.steps.length - 1;
            return (
              <li key={i} className="relative grid grid-cols-[32px_minmax(0,1fr)] gap-x-4">
                <div className="flex flex-col items-center">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#3182F6] text-[14px] font-bold text-white">{i + 1}</span>
                  {!last && <span className="mt-2 w-px flex-1 bg-[#E5E8EB]" />}
                </div>
                <div className={last ? "pb-2" : "pb-10"}>
                  <p className="pt-0.5 text-[18px] font-semibold leading-[1.65] text-[#191F28]"><Say text={st.text} /></p>
                  {st.tip && <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#6B7684]"><Say text={st.tip} /></p>}
                  <div data-play="" className="pointer-events-none mt-4 max-w-[560px] select-none" aria-hidden>{st.screen}</div>
                </div>
              </li>
            );
          })}
        </ol>
        {/* 넓은 화면: 왼쪽 글을 내리면 오른쪽 그림이 그 단계로 바뀜(그림은 화면 가운데 고정) */}
        <div className="mt-2 hidden xl:grid xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] xl:gap-10">
          <ol className="pb-[8vh]">
            {topic.steps.map((st, i) => (
              <li key={i} data-i={i} ref={(el) => { stepRefs.current[i] = el; }} onClick={() => setAct(i)}
                className={`flex min-h-[40vh] cursor-pointer flex-col justify-center transition-opacity duration-500 first:min-h-0 first:pb-[16vh] first:pt-8 ${act === i ? "opacity-100" : "opacity-25 hover:opacity-50"}`}>
                <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-bold transition-colors duration-500 ${act === i ? "bg-[#3182F6] text-white" : "bg-[#E5E8EB] text-[#6B7684]"}`}>{i + 1}</span>
                <p className="mt-3 text-[21px] font-bold leading-[1.55] tracking-[-0.01em] text-[#191F28]"><Say text={st.text} /></p>
                {st.tip && <p className="mt-2 text-[15px] leading-relaxed text-[#6B7684]"><Say text={st.tip} /></p>}
              </li>
            ))}
          </ol>
          <div>
            <div className="sticky pt-8" style={{ top: "calc(50vh - 170px)" }}>
              <div className="grid">
                {topic.steps.map((st, i) => (
                  <div key={i} data-play={act === i ? "" : undefined} aria-hidden
                    className={`pointer-events-none select-none [grid-area:1/1] transition-all duration-500 ease-out ${act === i ? "translate-y-0 scale-100 opacity-100" : i < act ? "-translate-y-4 scale-[0.98] opacity-0" : "translate-y-4 scale-[0.98] opacity-0"}`}>
                    {st.screen}
                  </div>
                ))}
              </div>
              <div className="mt-5 flex justify-center gap-1.5">
                {topic.steps.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${act === i ? "w-6 bg-[#3182F6]" : "w-1.5 bg-[#D1D6DB]"}`} />)}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-[#F2F4F6] pt-4">
          <button type="button" onClick={() => { onFinish?.(topic.key); setSel((next || GUIDE[0]).key); }}
            className="inline-flex h-10 items-center gap-0.5 rounded-full px-4 text-[15px] font-bold text-[#3182F6] transition-colors hover:bg-[#E8F3FF]">
            {next ? <>다음 · {next.title}<ChevronRight className="h-4 w-4" /></> : "처음부터 다시 보기"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 소개 주소 공개 화면: worship.stayon-platform.com/guide ──
export function WorshipGuide() {
  useEffect(() => { document.title = "콘티온 사용법 | STAYON 콘티온"; }, []);
  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#191F28]" style={{ wordBreak: "keep-all" }}>
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <a href="/" className="text-[17px] font-extrabold tracking-[-0.02em]">STAYON <span className="text-[#3182F6]">콘티온</span></a>
          <div className="flex items-center gap-2">
            <a href="/" className="rounded-xl bg-[#F2F4F6] px-3.5 py-2 text-[13px] font-bold text-[#333D4B] hover:bg-[#E5E8EB]">소개</a>
            <a href="/app" className="rounded-xl bg-[#191F28] px-3.5 py-2 text-[13px] font-bold text-white hover:bg-black">웹에서 시작하기</a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10 md:py-14">
        <div className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3FF] px-3 py-1 text-[13px] font-bold text-[#1B64DA]"><Music className="h-3.5 w-3.5" />콘티온 사용법</span>
          <h1 className="mt-3 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[36px]">무엇을 해 볼까요?</h1>
          <p className="mt-2 text-[16px] text-[#4E5968]">하고 싶은 일을 누르면, 누를 곳을 그림으로 알려 드려요</p>
        </div>
        <GuideBody initial={typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("t") || undefined : undefined} />
      </main>
    </div>
  );
}
