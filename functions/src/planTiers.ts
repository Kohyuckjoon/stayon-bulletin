// 요금제 등급 공개 사본(2026-12-04)
// 회원 정보(users)는 본인·운영자만 읽을 수 있어서, 로그인 안 한 성도가 보는 주보 화면은
// 그 교회가 베이직인지 스탠다드인지 알 수 없음. 그래서 users/{uid}.status 가 바뀔 때마다
// planTiers/{uid} = { status } 에 등급만 복사해 둠(다른 회원 정보는 넣지 않음).
//  - 결제 코드는 그대로: 결제가 users.status 를 바꾸면 이 기능이 따라서 복사
//  - planTiers 는 누구나 읽기, 쓰기는 서버·운영자만(firestore.rules)
//  - 이미 있는 교회는 운영자가 /super 회원 목록을 열 때 한 번에 채움(AdminJuboManagement)
import {onDocumentWritten} from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";

export const mirrorPlanTier = onDocumentWritten(
  {document: "users/{uid}"},
  async (event) => {
    const uid = event.params.uid;
    const ref = admin.firestore().doc(`planTiers/${uid}`);
    const after = event.data?.after;
    if (!after?.exists) {
      await ref.delete().catch(() => undefined);
      return;
    }
    const status = String(after.data()?.status || "");
    const beforeStatus = event.data?.before?.exists ?
      String(event.data.before.data()?.status || "") : null;
    if (beforeStatus === status) return; // 등급이 그대로면 쓰지 않음
    await ref.set({
      status,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
);
