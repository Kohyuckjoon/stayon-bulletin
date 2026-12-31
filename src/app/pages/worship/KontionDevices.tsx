// 콘티온 실제 앱 화면을 아이패드 + 아이폰 모형에 넣어 보여 주는 그림 (2026-12-22)
//  · 주보 첫 화면 3번째 장(콘티온)에서 씀. 예전 코드로 그린 휴대폰 그림을 대신함
//  · 아이패드는 뒤에 살짝 비스듬히, 아이폰은 앞에서 토스 소개 화면처럼 기울여 둥실 떠 있게
//  · 화면 사진: public/kontion-ipad.webp(웹 코드 바꾸기) · public/kontion-phone.webp(앱 홈)

export function KontionDevicesArt() {
  return (
    <div className="relative w-full max-w-[600px] aspect-[60/50] select-none" aria-hidden>
      <style>{`
@keyframes kd-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-10px) } }
@keyframes kd-shadow { 0%,100% { transform: scaleX(1); opacity: .5 } 50% { transform: scaleX(.86); opacity: .32 } }
.kd-float { animation: kd-float 5s ease-in-out infinite }
.kd-shadow { animation: kd-shadow 5s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) { .kd-float, .kd-shadow { animation: none } }
`}</style>

      {/* 바닥에 깔리는 은은한 빛 */}
      <div className="absolute left-[6%] right-[0%] bottom-[2%] h-[38%] rounded-full bg-[radial-gradient(closest-side,rgba(49,130,246,0.14),transparent)] blur-2xl" />

      {/* ── 아이패드(가로) ── */}
      <div className="absolute left-0 top-[4%] w-[86%]" >
        <div style={{ transform: "rotate(-2deg)" }} /* (2026-12-22) 3D로 기울이면 글자가 흐려져서 평면 회전만 */>
          {/* 알루미늄 테두리 */}
          <div className="relative rounded-[22px] p-[2.5px] bg-[linear-gradient(140deg,#eceef1_0%,#a9adb4_28%,#d6d8dc_55%,#8f939a_100%)] shadow-[0_40px_70px_-20px_rgba(15,23,42,0.45),0_12px_24px_-8px_rgba(15,23,42,0.25)]">
            {/* 검은 베젤 */}
            <div className="relative rounded-[19.5px] bg-[#0b0c0e] p-[3.2%]">
              {/* 전면 카메라 */}
              <span className="absolute left-1/2 top-[1.3%] h-[5px] w-[5px] -translate-x-1/2 rounded-full bg-[#1d2330] ring-1 ring-[#2c3444]" />
              <div className="relative overflow-hidden rounded-[11px] bg-[#F4F5F7] aspect-[2360/1640]">
                <img src="/kontion-ipad.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-left-top" />
                {/* 유리 반사광 */}
                <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0)_38%)]" />
              </div>
            </div>
            {/* 윗면 버튼 */}
            <span className="absolute -top-[2px] right-[9%] h-[3px] w-[9%] rounded-t-full bg-[#9a9ea5]" />
          </div>
        </div>
      </div>

      {/* ── 아이폰(세로) — 토스처럼 기울여 앞에 둥실 ── */}
      <div className="absolute right-[1%] bottom-[0%] w-[39%]">
        {/* 바닥 그림자 */}
        <div className="kd-shadow absolute -bottom-[5%] left-[8%] right-[2%] h-[7%] rounded-[50%] bg-[rgba(15,23,42,0.35)] blur-xl" />
        <div className="kd-float">
          <div>
            <div style={{ transform: "rotate(8deg)" }}>
              {/* 티타늄 테두리 */}
              <div className="relative rounded-[36px] p-[3px] bg-[linear-gradient(150deg,#f1f4f8_0%,#b8c2cf_22%,#e3e8ee_48%,#8e9aab_78%,#cfd6df_100%)] shadow-[0_50px_60px_-24px_rgba(15,23,42,0.55),0_18px_30px_-12px_rgba(15,23,42,0.35)]">
                {/* 옆 버튼들 */}
                <span className="absolute -left-[3px] top-[17%] h-[5%] w-[3px] rounded-l-sm bg-[#a7b1be]" />
                <span className="absolute -left-[3px] top-[25%] h-[8%] w-[3px] rounded-l-sm bg-[#a7b1be]" />
                <span className="absolute -left-[3px] top-[35%] h-[8%] w-[3px] rounded-l-sm bg-[#a7b1be]" />
                <span className="absolute -right-[3px] top-[28%] h-[12%] w-[3px] rounded-r-sm bg-[#a7b1be]" />
                {/* 검은 베젤 */}
                <div className="rounded-[33px] bg-[#0b0c0e] p-[5px]">
                  <div className="relative flex flex-col overflow-hidden rounded-[28px] bg-[#F4F5F7] aspect-[9/19.5]">
                    {/* 상태 표시줄 + 다이내믹 아일랜드 */}
                    <div className="relative flex h-[7%] shrink-0 items-center justify-between px-[9%] pt-[2%] text-[9px] font-semibold text-[#191F28]">
                      <span>9:41</span>
                      <span className="flex items-center gap-[3px]">
                        <span className="flex items-end gap-[1.5px]">{[3, 4.5, 6, 7.5].map((h) => <span key={h} className="w-[2px] rounded-[1px] bg-[#191F28]" style={{ height: h }} />)}</span>
                        <span className="relative ml-[2px] h-[7px] w-[14px] rounded-[2.5px] border border-[#191F28]/60 p-[1px]"><span className="block h-full w-[80%] rounded-[1px] bg-[#191F28]" /></span>
                      </span>
                      <span className="absolute left-1/2 top-[22%] h-[52%] w-[32%] -translate-x-1/2 rounded-full bg-[#0b0c0e]" />
                    </div>
                    <div className="relative min-h-0 flex-1">
                      <img src="/kontion-phone.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
                    </div>
                    {/* 홈 인디케이터 */}
                    <span className="absolute bottom-[1.2%] left-1/2 h-[4px] w-[34%] -translate-x-1/2 rounded-full bg-[#191F28]/80" />
                    {/* 유리 반사광 */}
                    <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0)_34%)]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// (2026-12-22) 실제로 화면에 쓰는 것: 위 그림을 3배 고화질 사진 한 장으로 미리 뽑아 둔 것.
// 화면에서 기울이며 줄이면 글자가 깨져서(브라우저가 대충 그림) 토스처럼 "미리 그린 사진"을 보여 줌.
// 위 그림(KontionDevicesArt)을 고치면 사진(public/kontion-devices-780·1560·2340.webp)도 다시 뽑아야 함
// (뽑는 법: 780px 칸(여백 위70·옆90·아래110)에 KontionDevicesArt만 띄우고 3배율로 투명 배경 캡처 → cwebp)
export function KontionDevices() {
  // 사진에는 그림자가 잘리지 않게 사방 여백(위 70 · 옆 90 · 아래 110 / 기기 칸 600)이 들어 있어서
  // 칸보다 크게 두고 바깥 여백만큼 음수 마진으로 당김 → 기기 크기는 예전과 같음
  return (
    <div className="w-full max-w-[600px]">
      <img
        src="/kontion-devices-1560.webp"
        srcSet="/kontion-devices-780.webp 780w, /kontion-devices-1560.webp 1560w, /kontion-devices-2340.webp 2340w"
        sizes="(min-width: 1024px) 780px, 130vw"
        width={780} height={680}
        alt="콘티온 앱 화면 — 아이패드 코드 바꾸기 · 아이폰 홈"
        className="pointer-events-none relative h-auto w-[130%] max-w-none select-none ml-[-15%] mt-[-11.67%] mb-[-18.33%]"
        draggable={false}
      />
    </div>
  );
}
