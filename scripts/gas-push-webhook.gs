/**
 * 회선 매니저 · Google Apps Script 즉시 푸시 발송 웹훅
 *
 * [설치 방법]
 * 1. https://script.google.com/ 접속 → "새 프로젝트" 생성
 * 2. 이 파일의 전체 코드를 Code.gs에 붙여넣고 저장
 * 3. 왼쪽 톱니바퀴(프로젝트 설정) → "스크립트 속성" → "스크립트 속성 추가":
 *    - 속성: FIREBASE_SERVICE_ACCOUNT_JSON
 *    - 값: Firebase 서비스 계정 JSON 전체 문자열
 * 4. 상단 함수 선택에서 `testGasSetup` 실행(Run) → Google 권한 승인 및 연결 테스트 확인
 * 5. 오른쪽 위 "배포" → "새 배포" → 유형: "웹 앱"
 *    - 다음 사용자 권한으로 실행: "나(byongchanjeon@gmail.com)"
 *    - 액세스 권한이 있는 사용자: "모든 사용자"
 *    - 배포 후 생성된 웹 앱 URL(`https://script.google.com/macros/s/.../exec`) 복사
 * 6. 복사한 URL을 GitHub Secrets `VITE_GAS_PUSH_WEBHOOK_URL`에 등록(또는 전달)
 */

var ADMIN_EMAIL = 'byongchanjeon@gmail.com';
var OAUTH_TOKEN_CACHE_KEY = 'fcm_firestore_oauth_token_v1';

function getServiceAccount_() {
  var raw = PropertiesService.getScriptProperties().getProperty('FIREBASE_SERVICE_ACCOUNT_JSON');
  if (!raw || !raw.trim()) {
    throw new Error('스크립트 속성 FIREBASE_SERVICE_ACCOUNT_JSON 이 설정되지 않았습니다.');
  }
  var parsed = JSON.parse(raw);
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON 형식이 올바르지 않습니다.');
  }
  parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
  return parsed;
}

function base64UrlEncode_(input) {
  var bytes = typeof input === 'string' ? Utilities.newBlob(input).getBytes() : input;
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function getGoogleAccessToken_(sa) {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(OAUTH_TOKEN_CACHE_KEY);
  if (cached) return cached;

  var nowSec = Math.floor(Date.now() / 1000);
  var header = base64UrlEncode_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  var claim = base64UrlEncode_(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  var signingInput = header + '.' + claim;
  var signature = Utilities.computeRsaSha256Signature(signingInput, sa.private_key);
  var jwt = signingInput + '.' + base64UrlEncode_(signature);

  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    },
    muteHttpExceptions: true,
  });

  if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
    throw new Error('OAuth 토큰 발급 실패: ' + res.getContentText());
  }

  var tokenData = JSON.parse(res.getContentText());
  var accessToken = tokenData.access_token;
  cache.put(OAUTH_TOKEN_CACHE_KEY, accessToken, 3000);
  return accessToken;
}

function firestoreBaseUrl_(projectId) {
  return (
    'https://firestore.googleapis.com/v1/projects/' +
    encodeURIComponent(projectId) +
    '/databases/(default)/documents'
  );
}

function firestoreRequest_(url, token, method, body, ignoreNotFound) {
  var options = {
    method: method || 'get',
    headers: {
      Authorization: 'Bearer ' + token,
    },
    muteHttpExceptions: true,
  };
  if (body !== undefined && body !== null) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  var res = UrlFetchApp.fetch(url, options);
  var code = res.getResponseCode();
  if (ignoreNotFound && code === 404) return null;
  if (code < 200 || code >= 300) {
    throw new Error('Firestore API 오류 (' + code + '): ' + res.getContentText());
  }
  var text = res.getContentText();
  return text ? JSON.parse(text) : {};
}

function readStringField_(fields, key) {
  if (!fields || !fields[key]) return '';
  return typeof fields[key].stringValue === 'string' ? fields[key].stringValue : '';
}

function collectTokenDocs_(docs) {
  var list = [];
  var seen = {};
  if (!Array.isArray(docs)) return list;
  for (var i = 0; i < docs.length; i++) {
    var d = docs[i];
    if (!d || !d.fields) continue;
    var token = readStringField_(d.fields, 'token').trim();
    if (token && !seen[token]) {
      seen[token] = true;
      list.push({ name: d.name, token: token });
    }
  }
  return list;
}

function resolveTargetTokenDocs_(baseUrl, accessToken, fields) {
  var type = readStringField_(fields, 'type');

  if (type === 'info_broadcast') {
    var queryRes = firestoreRequest_(baseUrl + ':runQuery', accessToken, 'post', {
      structuredQuery: {
        from: [{ collectionId: 'pushTokens', allDescendants: true }],
      },
    });
    var docs = [];
    if (Array.isArray(queryRes)) {
      for (var i = 0; i < queryRes.length; i++) {
        if (queryRes[i] && queryRes[i].document) {
          docs.push(queryRes[i].document);
        }
      }
    }
    return collectTokenDocs_(docs);
  }

  if (type === 'feedback_submitted' || type === 'member_joined' || type === 'member_withdrawn') {
    var memberRes = firestoreRequest_(baseUrl + ':runQuery', accessToken, 'post', {
      structuredQuery: {
        from: [{ collectionId: 'memberDirectory' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'email' },
            op: 'EQUAL',
            value: { stringValue: ADMIN_EMAIL },
          },
        },
        limit: 5,
      },
    });
    var adminUid = '';
    if (Array.isArray(memberRes)) {
      for (var j = 0; j < memberRes.length; j++) {
        var docItem = memberRes[j] && memberRes[j].document;
        if (docItem && docItem.name) {
          var parts = docItem.name.split('/');
          adminUid = parts[parts.length - 1];
          break;
        }
      }
    }
    if (!adminUid) return [];
    var adminTokenRes = firestoreRequest_(
      baseUrl + '/users/' + encodeURIComponent(adminUid) + '/pushTokens?pageSize=100',
      accessToken,
      'get',
      null,
      true
    );
    return collectTokenDocs_(adminTokenRes && adminTokenRes.documents);
  }

  if (type === 'feedback_reply') {
    var targetUid = readStringField_(fields, 'targetUid').trim();
    if (!targetUid) return [];
    var userTokenRes = firestoreRequest_(
      baseUrl + '/users/' + encodeURIComponent(targetUid) + '/pushTokens?pageSize=100',
      accessToken,
      'get',
      null,
      true
    );
    return collectTokenDocs_(userTokenRes && userTokenRes.documents);
  }

  return [];
}

function patchOutboxDoc_(docUrl, accessToken, fieldsObj, fieldPaths, updateTimePrecondition) {
  var params = fieldPaths.map(function (p) {
    return 'updateMask.fieldPaths=' + encodeURIComponent(p);
  });
  if (updateTimePrecondition) {
    params.push('currentDocument.updateTime=' + encodeURIComponent(updateTimePrecondition));
  }
  return firestoreRequest_(
    docUrl + '?' + params.join('&'),
    accessToken,
    'patch',
    { fields: fieldsObj }
  );
}

function sendFcmBatch_(sa, accessToken, tokenDocs, spec) {
  var fcmUrl =
    'https://fcm.googleapis.com/v1/projects/' +
    encodeURIComponent(sa.project_id) +
    '/messages:send';

  var successCount = 0;
  var failureCount = 0;
  var removedInvalidTokens = 0;

  for (var i = 0; i < tokenDocs.length; i += 50) {
    var chunk = tokenDocs.slice(i, i + 50);
    var requests = chunk.map(function (entry) {
      return {
        url: fcmUrl,
        method: 'post',
        contentType: 'application/json',
        headers: {
          Authorization: 'Bearer ' + accessToken,
        },
        payload: JSON.stringify({
          message: {
            token: entry.token,
            notification: {
              title: spec.title,
              body: spec.body,
            },
            webpush: {
              notification: {
                icon: 'https://phone.ckeis.com/icon-192.png',
                badge: 'https://phone.ckeis.com/icon-192.png',
                tag: spec.tag,
              },
              fcm_options: {
                link: spec.url,
              },
            },
            data: spec.data,
          },
        }),
        muteHttpExceptions: true,
      };
    });

    var responses = UrlFetchApp.fetchAll(requests);
    for (var k = 0; k < responses.length; k++) {
      var resp = responses[k];
      var code = resp.getResponseCode();
      if (code >= 200 && code < 300) {
        successCount += 1;
      } else {
        failureCount += 1;
        var errText = resp.getContentText();
        if (
          errText.indexOf('UNREGISTERED') !== -1 ||
          errText.indexOf('not a valid FCM registration token') !== -1
        ) {
          try {
            firestoreRequest_(
              'https://firestore.googleapis.com/v1/' + chunk[k].name,
              accessToken,
              'delete',
              null,
              true
            );
            removedInvalidTokens += 1;
          } catch (delErr) {
            // ignore cleanup failure
          }
        }
      }
    }
  }

  return {
    successCount: successCount,
    failureCount: failureCount,
    removedInvalidTokens: removedInvalidTokens,
  };
}

function processOutboxEvent_(eventId) {
  var sa = getServiceAccount_();
  var accessToken = getGoogleAccessToken_(sa);
  var baseUrl = firestoreBaseUrl_(sa.project_id);
  var docUrl = baseUrl + '/pushOutbox/' + encodeURIComponent(eventId);

  var eventDoc = firestoreRequest_(docUrl, accessToken, 'get', null, true);
  if (!eventDoc || !eventDoc.fields) {
    return { ok: false, reason: 'not_found' };
  }

  var status = readStringField_(eventDoc.fields, 'status');
  if (status !== 'pending') {
    return { ok: true, skipped: true, status: status };
  }

  // 동시 호출 시 중복 발송 방지를 위해 precondition으로 상태 선점
  try {
    patchOutboxDoc_(
      docUrl,
      accessToken,
      { status: { stringValue: 'processing' } },
      ['status'],
      eventDoc.updateTime
    );
  } catch (claimErr) {
    return { ok: true, skipped: true, reason: 'already_claimed' };
  }

  var title = readStringField_(eventDoc.fields, 'title') || '회선 매니저 · 알림';
  var body =
    readStringField_(eventDoc.fields, 'body') || '앱에서 새 알림 내용을 확인해 주세요.';
  var tag = readStringField_(eventDoc.fields, 'tag') || 'outbox-' + eventId;
  var url = readStringField_(eventDoc.fields, 'url') || 'https://phone.ckeis.com/';
  var eventType = readStringField_(eventDoc.fields, 'type');

  var tokenDocs = resolveTargetTokenDocs_(baseUrl, accessToken, eventDoc.fields);
  var sendRes = sendFcmBatch_(sa, accessToken, tokenDocs, {
    title: title,
    body: body,
    tag: tag,
    url: url,
    data: {
      url: url,
      tag: tag,
      title: title,
      body: body,
      count: '1',
      eventType: eventType,
    },
  });

  patchOutboxDoc_(
    docUrl,
    accessToken,
    {
      status: { stringValue: 'sent' },
      sentAt: { stringValue: new Date().toISOString() },
      successCount: { integerValue: String(sendRes.successCount) },
      failureCount: { integerValue: String(sendRes.failureCount) },
      removedInvalidTokens: { integerValue: String(sendRes.removedInvalidTokens) },
    },
    ['status', 'sentAt', 'successCount', 'failureCount', 'removedInvalidTokens']
  );

  return {
    ok: true,
    tokens: tokenDocs.length,
    successCount: sendRes.successCount,
    failureCount: sendRes.failureCount,
  };
}

function readIntField_(fields, key) {
  if (!fields || !fields[key]) return 0;
  if (fields[key].integerValue !== undefined) return Number(fields[key].integerValue) || 0;
  if (fields[key].doubleValue !== undefined) return Number(fields[key].doubleValue) || 0;
  return 0;
}

/**
 * 매일 오전 8시(KST) 이후 첫 실행 시(08:00~08:05 KST) 당일 일정 요약 푸시를 발송합니다.
 * everyMinutes(5) 트리거와 함께 사용하며, 오전 8시 이전 및 당일 처리 완료 이후에는 즉시 종료됩니다.
 */
function runDailySchedulePush(forceRun) {
  var isForced = forceRun === true;
  var now = new Date();
  var kstHour = Number(Utilities.formatDate(now, 'Asia/Seoul', 'H'));
  if (!isForced && kstHour < 8) {
    return;
  }

  var targetDate = Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd');
  var props = PropertiesService.getScriptProperties();
  if (!isForced && props.getProperty('DAILY_PUSH_DONE_DATE') === targetDate) {
    return;
  }

  var sa = getServiceAccount_();
  var accessToken = getGoogleAccessToken_(sa);
  var baseUrl = firestoreBaseUrl_(sa.project_id);
  var cleanupCutoffDate = Utilities.formatDate(
    new Date(Date.now() - 7 * 86400000),
    'Asia/Seoul',
    'yyyy-MM-dd'
  );

  var dueRes = firestoreRequest_(baseUrl + ':runQuery', accessToken, 'post', {
    structuredQuery: {
      from: [{ collectionId: 'scheduledPushAlerts' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'date' },
          op: 'EQUAL',
          value: { stringValue: targetDate },
        },
      },
    },
  });

  var sentUsers = 0;
  var totalSuccess = 0;
  var totalFailure = 0;

  if (Array.isArray(dueRes)) {
    for (var i = 0; i < dueRes.length; i++) {
      var docItem = dueRes[i] && dueRes[i].document;
      if (!docItem || !docItem.fields || !docItem.name) continue;
      var fields = docItem.fields;
      var uid = readStringField_(fields, 'uid');
      var count = readIntField_(fields, 'count');
      var alreadySentDate = readStringField_(fields, 'sentDate');
      if (!uid || count <= 0 || alreadySentDate === targetDate) continue;

      var tokenRes = firestoreRequest_(
        baseUrl + '/users/' + encodeURIComponent(uid) + '/pushTokens?pageSize=100',
        accessToken,
        'get',
        null,
        true
      );
      var tokenDocs = collectTokenDocs_(tokenRes && tokenRes.documents);
      if (tokenDocs.length === 0) continue;

      var tag = 'phone-manage-' + targetDate;
      var title = '회선 매니저 · 오늘의 일정 알림';
      var body =
        '오늘(' +
        targetDate +
        ') 확인할 회선·페이백 일정이 ' +
        count +
        '건 있습니다. 앱을 열어 확인해 주세요.';
      var url = 'https://phone.ckeis.com/';

      var sendRes = sendFcmBatch_(sa, accessToken, tokenDocs, {
        title: title,
        body: body,
        tag: tag,
        url: url,
        data: {
          url: url,
          tag: tag,
          date: targetDate,
          count: String(count),
        },
      });

      sentUsers += 1;
      totalSuccess += sendRes.successCount;
      totalFailure += sendRes.failureCount;

      if (sendRes.successCount > 0) {
        patchOutboxDoc_(
          'https://firestore.googleapis.com/v1/' + docItem.name,
          accessToken,
          {
            sentDate: { stringValue: targetDate },
            sentAt: { stringValue: new Date().toISOString() },
          },
          ['sentDate', 'sentAt']
        );
      }
    }
  }

  // 7일 지난 과거 예약 문서 정리
  var staleRes = firestoreRequest_(baseUrl + ':runQuery', accessToken, 'post', {
    structuredQuery: {
      from: [{ collectionId: 'scheduledPushAlerts' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'date' },
          op: 'LESS_THAN',
          value: { stringValue: cleanupCutoffDate },
        },
      },
    },
  });

  var cleaned = 0;
  if (Array.isArray(staleRes)) {
    for (var j = 0; j < staleRes.length; j++) {
      var staleDoc = staleRes[j] && staleRes[j].document;
      if (staleDoc && staleDoc.name) {
        try {
          firestoreRequest_(
            'https://firestore.googleapis.com/v1/' + staleDoc.name,
            accessToken,
            'delete',
            null,
            true
          );
          cleaned += 1;
        } catch (delErr) {
          // ignore cleanup failure
        }
      }
    }
  }

  if (!isForced) {
    props.setProperty('DAILY_PUSH_DONE_DATE', targetDate);
  }

  Logger.log(
    '[daily-push] date=' +
      targetDate +
      ' sentUsers=' +
      sentUsers +
      ' success=' +
      totalSuccess +
      ' failure=' +
      totalFailure +
      ' cleaned=' +
      cleaned
  );
}

/**
 * Apps Script 에디터에서 1회 실행하면 5분 주기 체크로 매일 오전 8시 00~05분(KST)에 자동 발송됩니다.
 * (기존 atHour 방식은 해당 시간대 내 임의 시각에 실행되어 지연될 수 있으므로 5분 주기로 정시성을 확보합니다.)
 */
function setupDailyPushTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runDailySchedulePush') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('runDailySchedulePush')
    .timeBased()
    .everyMinutes(5)
    .create();
  Logger.log('매일 오전 8시(5분 간격 체크, 08:00~08:05 KST) 일일 푸시 트리거 등록 완료!');
}

/**
 * 수동으로 오늘 일정 푸시를 즉시 실행할 때 사용합니다.
 */
function runDailySchedulePushNow() {
  runDailySchedulePush(true);
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var eventId = payload && payload.eventId ? String(payload.eventId).trim() : '';
    if (!eventId) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: 'missing_eventId' })
      ).setMimeType(ContentService.MimeType.JSON);
    }
    var result = processOutboxEvent_(eventId);
    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({ ok: true, service: 'phone-manage-push-webhook' })
  ).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Apps Script 에디터에서 권한 승인 및 연결 상태를 확인할 때 1회 실행하세요.
 */
function testGasSetup() {
  var sa = getServiceAccount_();
  var token = getGoogleAccessToken_(sa);
  var baseUrl = firestoreBaseUrl_(sa.project_id);
  var res = firestoreRequest_(baseUrl + '/pushOutbox?pageSize=1', token, 'get', null, true);
  Logger.log(
    '연결 성공! project_id=' +
      sa.project_id +
      ', docs=' +
      (res && res.documents ? res.documents.length : 0)
  );
}
