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

function getKstHour() {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  return Number(hourStr) % 24;
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

async function main() {
  const onlyAfterKstHourRaw = process.env.ONLY_AFTER_KST_HOUR?.trim();
  const testAdmin = process.env.TEST_ADMIN === 'true';
  if (!testAdmin && onlyAfterKstHourRaw) {
    const minHour = Number(onlyAfterKstHourRaw);
    const currentKstHour = getKstHour();
    if (Number.isFinite(minHour) && currentKstHour < minHour) {
      console.log(
        `[daily-push] skipped: currentKstHour=${currentKstHour} < minHour=${minHour}`
      );
      return;
    }
  }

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

  if (testAdmin) {
    const adminEmail = 'byongchanjeon@gmail.com';
    const membersSnap = await db.collection('memberDirectory').get();
    const adminDoc = membersSnap.docs.find(
      (d) => String(d.get('email') || '').toLowerCase() === adminEmail
    );
    if (!adminDoc) {
      throw new Error(`memberDirectory에서 관리자 계정(${adminEmail})을 찾지 못했습니다.`);
    }

    const adminUid = adminDoc.id;
    const tokenSnap = await db.collection('users').doc(adminUid).collection('pushTokens').get();
    const tokenEntries = [];
    for (const tokenDoc of tokenSnap.docs) {
      const tokenVal = tokenDoc.get('token');
      if (typeof tokenVal === 'string' && tokenVal.trim()) {
        tokenEntries.push({ ref: tokenDoc.ref, token: tokenVal.trim() });
      }
    }

    if (tokenEntries.length === 0) {
      console.log(
        `[test-admin] 관리자 계정(${adminEmail})에 등록된 푸시 토큰이 없습니다. 마이페이지에서 푸시 알림을 먼저 켜주세요.`
      );
      return;
    }

    const testTag = `phone-manage-test-${Date.now()}`;
    const customTitle = process.env.TEST_TITLE?.trim();
    const customBody = process.env.TEST_BODY?.trim();
    const testMessage = {
      tokens: tokenEntries.map((t) => t.token),
      notification: {
        title: customTitle || '회선 매니저 · 테스트 푸시 알림',
        body:
          customBody ||
          '관리자 계정(byongchanjeon@gmail.com) 백그라운드 푸시 알림 정상 연동 테스트입니다.',
      },
      webpush: {
        notification: {
          icon: 'https://phone.ckeis.com/icon-192.png',
          badge: 'https://phone.ckeis.com/icon-192.png',
          tag: testTag,
        },
        fcmOptions: {
          link: 'https://phone.ckeis.com/',
        },
      },
      data: {
        url: 'https://phone.ckeis.com/',
        tag: testTag,
        date: targetDate,
        count: '1',
        test: 'true',
      },
    };

    const response = await messaging.sendEachForMulticast(testMessage);
    const cleanupBatch = db.batch();
    let removedInvalidTokens = 0;
    response.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error && INVALID_TOKEN_CODES.has(resp.error.code)) {
        cleanupBatch.delete(tokenEntries[idx].ref);
        removedInvalidTokens += 1;
      }
    });
    if (removedInvalidTokens > 0) {
      await cleanupBatch.commit();
    }

    console.log(
      `[test-admin] tokens=${tokenEntries.length} success=${response.successCount} failure=${response.failureCount} removedInvalidTokens=${removedInvalidTokens}`
    );
    return;
  }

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
        tag: `phone-manage-${targetDate}`,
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
