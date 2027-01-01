import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const ADMIN_EMAIL = 'byongchanjeon@gmail.com';
const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

async function collectTokensFromCollection(snap) {
  const entries = [];
  const seen = new Set();
  for (const docSnap of snap.docs) {
    const token = docSnap.get('token');
    if (typeof token === 'string' && token.trim() && !seen.has(token.trim())) {
      seen.add(token.trim());
      entries.push({ ref: docSnap.ref, token: token.trim() });
    }
  }
  return entries;
}

async function resolveTargetTokens(db, eventData) {
  const type = String(eventData.type || '');

  if (type === 'info_broadcast') {
    const snap = await db.collectionGroup('pushTokens').get();
    return collectTokensFromCollection(snap);
  }

  if (type === 'feedback_submitted' || type === 'member_joined' || type === 'member_withdrawn') {
    const membersSnap = await db.collection('memberDirectory').get();
    const adminDoc = membersSnap.docs.find(
      (d) => String(d.get('email') || '').toLowerCase() === ADMIN_EMAIL
    );
    if (!adminDoc) return [];
    const tokenSnap = await db
      .collection('users')
      .doc(adminDoc.id)
      .collection('pushTokens')
      .get();
    return collectTokensFromCollection(tokenSnap);
  }

  if (type === 'feedback_reply') {
    const targetUid = typeof eventData.targetUid === 'string' ? eventData.targetUid.trim() : '';
    if (!targetUid) return [];
    const tokenSnap = await db
      .collection('users')
      .doc(targetUid)
      .collection('pushTokens')
      .get();
    return collectTokensFromCollection(tokenSnap);
  }

  return [];
}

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

  const pendingSnap = await db
    .collection('pushOutbox')
    .where('status', '==', 'pending')
    .get();

  console.log(`[push-outbox] pending=${pendingSnap.size}`);

  for (const eventDoc of pendingSnap.docs) {
    const data = eventDoc.data();
    const title = String(data.title || '회선 매니저 · 알림').slice(0, 120);
    const body = String(data.body || '앱에서 새 알림 내용을 확인해 주세요.').slice(0, 280);
    const tag = String(data.tag || `outbox-${eventDoc.id}`);
    const url = String(data.url || 'https://phone.ckeis.com/');

    try {
      const tokenEntries = await resolveTargetTokens(db, data);
      let successCount = 0;
      let failureCount = 0;
      let removedInvalidTokens = 0;

      for (let i = 0; i < tokenEntries.length; i += 500) {
        const chunk = tokenEntries.slice(i, i + 500);
        const response = await messaging.sendEachForMulticast({
          tokens: chunk.map((t) => t.token),
          notification: { title, body },
          webpush: {
            notification: {
              icon: 'https://phone.ckeis.com/icon-192.png',
              badge: 'https://phone.ckeis.com/icon-192.png',
              tag,
            },
            fcmOptions: {
              link: url,
            },
          },
          data: {
            url,
            tag,
            title,
            body,
            count: '1',
            eventType: String(data.type || ''),
          },
        });

        successCount += response.successCount;
        failureCount += response.failureCount;

        const cleanupBatch = db.batch();
        let hasCleanup = false;
        response.responses.forEach((resp, idx) => {
          if (!resp.success && resp.error && INVALID_TOKEN_CODES.has(resp.error.code)) {
            cleanupBatch.delete(chunk[idx].ref);
            removedInvalidTokens += 1;
            hasCleanup = true;
          }
        });
        if (hasCleanup) {
          await cleanupBatch.commit();
        }
      }

      await eventDoc.ref.set(
        {
          status: 'sent',
          sentAt: new Date().toISOString(),
          successCount,
          failureCount,
          removedInvalidTokens,
        },
        { merge: true }
      );
      console.log(
        `[push-outbox] sent id=${eventDoc.id} type=${data.type} tokens=${tokenEntries.length} success=${successCount} failure=${failureCount}`
      );
    } catch (err) {
      await eventDoc.ref.set(
        {
          status: 'error',
          errorMessage: err instanceof Error ? err.message : String(err),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      console.error(`[push-outbox] failed id=${eventDoc.id}:`, err);
    }
  }

  // 7일 지난 발송 완료 이벤트 정리
  const cutoffIso = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const staleSnap = await db
    .collection('pushOutbox')
    .where('createdAt', '<', cutoffIso)
    .get();
  if (!staleSnap.empty) {
    for (let i = 0; i < staleSnap.docs.length; i += 400) {
      const batch = db.batch();
      for (const d of staleSnap.docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  }
}

main().catch((err) => {
  console.error('[push-outbox] fatal error:', err);
  process.exit(1);
});
