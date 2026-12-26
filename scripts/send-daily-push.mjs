import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

function getKstDateString(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

async function main() {
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawServiceAccount) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON 환경변수가 비어 있습니다.');
  }

  const serviceAccount = JSON.parse(rawServiceAccount);
  if (getApps().length === 0) {
    initializeApp({
      credential: cert(serviceAccount),
    });
  }

  const db = getFirestore();
  const messaging = getMessaging();

  const targetDate = process.env.TARGET_DATE?.trim() || getKstDateString(0);
  const dryRun = process.env.DRY_RUN === 'true';
  const cleanupCutoffDate = getKstDateString(-7);

  console.log(`[daily-push] targetDate=${targetDate} dryRun=${dryRun}`);

  const dueSnap = await db
    .collection('scheduledPushAlerts')
    .where('date', '==', targetDate)
    .get();

  let sentUsers = 0;
  let totalSuccessTokens = 0;
  let totalFailureTokens = 0;
  let removedInvalidTokens = 0;

  for (const alertDoc of dueSnap.docs) {
    const data = alertDoc.data();
    const uid = typeof data.uid === 'string' ? data.uid : '';
    const count = typeof data.count === 'number' ? data.count : 0;
    const alreadySentDate = typeof data.sentDate === 'string' ? data.sentDate : '';

    if (!uid || count <= 0 || alreadySentDate === targetDate) {
      continue;
    }

    const tokenSnap = await db.collection('users').doc(uid).collection('pushTokens').get();
    if (tokenSnap.empty) {
      continue;
    }

    const tokenEntries = [];
    for (const tokenDoc of tokenSnap.docs) {
      const tokenVal = tokenDoc.get('token');
      if (typeof tokenVal === 'string' && tokenVal.trim()) {
        tokenEntries.push({ ref: tokenDoc.ref, token: tokenVal.trim() });
      }
    }

    if (tokenEntries.length === 0) {
      continue;
    }

    const message = {
      tokens: tokenEntries.map((t) => t.token),
      notification: {
        title: '회선 매니저 · 오늘의 일정 알림',
        body: `오늘(${targetDate}) 확인할 회선·페이백 일정이 ${count}건 있습니다. 앱을 열어 확인해 주세요.`,
      },
      webpush: {
        notification: {
          icon: 'https://phone.ckeis.com/icon-192.png',
          badge: 'https://phone.ckeis.com/icon-192.png',
          tag: `phone-manage-${targetDate}`,
        },
        fcmOptions: {
          link: 'https://phone.ckeis.com/',
        },
      },
      data: {
        url: 'https://phone.ckeis.com/',
        date: targetDate,
        count: String(count),
      },
    };

    if (dryRun) {
      console.log(
        `[dry-run] uid=${uid.slice(0, 8)}... count=${count} tokens=${tokenEntries.length}`
      );
      continue;
    }

    const response = await messaging.sendEachForMulticast(message);
    sentUsers += 1;
    totalSuccessTokens += response.successCount;
    totalFailureTokens += response.failureCount;

    const cleanupBatch = db.batch();
    let hasCleanup = false;
    response.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error && INVALID_TOKEN_CODES.has(resp.error.code)) {
        cleanupBatch.delete(tokenEntries[idx].ref);
        removedInvalidTokens += 1;
        hasCleanup = true;
      }
    });

    if (hasCleanup) {
      await cleanupBatch.commit();
    }

    if (response.successCount > 0) {
      await alertDoc.ref.set(
        {
          sentDate: targetDate,
          sentAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }
  }

  // 7일 지난 과거 예약 큐 문서 정리
  const staleSnap = await db
    .collection('scheduledPushAlerts')
    .where('date', '<', cleanupCutoffDate)
    .get();

  let cleanedStaleDocs = 0;
  if (!dryRun && !staleSnap.empty) {
    for (let i = 0; i < staleSnap.docs.length; i += 400) {
      const batch = db.batch();
      for (const d of staleSnap.docs.slice(i, i + 400)) {
        batch.delete(d.ref);
        cleanedStaleDocs += 1;
      }
      await batch.commit();
    }
  }

  console.log(
    `[daily-push] done: docs=${dueSnap.size} sentUsers=${sentUsers} successTokens=${totalSuccessTokens} failureTokens=${totalFailureTokens} removedInvalidTokens=${removedInvalidTokens} cleanedStaleDocs=${cleanedStaleDocs}`
  );
}

main().catch((err) => {
  console.error('[daily-push] fatal error:', err);
  process.exit(1);
});
