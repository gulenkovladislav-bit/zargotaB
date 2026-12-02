(function (w) {
  'use strict';

  var SESSION_KEY = 'zargota_vtt_session_v4';
  var TAB_ID_KEY = 'zargota_vtt_tab_id_v1';
  var TAB_STARTED_KEY = 'zargota_vtt_tab_started_v1';
  var TAB_CHANNEL_NAME = 'zargota-session-tabs-v1';
  var SYNC_LOG_KEY = 'zargota_sync_events_v1';
  var CAMPAIGN_HERO_KEYS = {
    '1776627463516':'evan','1776626039651':'melissa','1776463717210':'esteros','1778221131899':'vrotik','1778221143711':'lin-yin'
  };
  var MAX_PLAYERS = 5;
  var FIREBASE_VERSION = '12.16.0';
  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyANMOAF1EtUSeMbjCTD_pcT8oHZFdzGRIA',
    authDomain: 'zargota-vtt.firebaseapp.com',
    databaseURL: 'https://zargota-vtt-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'zargota-vtt',
    storageBucket: 'zargota-vtt.firebasestorage.app',
    messagingSenderId: '921606613052',
    appId: '1:921606613052:web:59b1814c23c68d0ea2fb39'
  };

  function localFirebaseEmulatorEnabled() {
    try {
      var hostname=String(w.location&&w.location.hostname||'').toLowerCase();
      if(hostname!=='localhost'&&hostname!=='127.0.0.1'&&hostname!=='::1')return false;
      return new URLSearchParams(w.location.search||'').get('firebase_emulator')==='1';
    } catch(error) { return false; }
  }

  var listeners = [];
  var firebase = null;
  var auth = null;
  var db = null;
  var currentRoom = null;
  var currentCampaign = null;
  var roomUnsubscribe = null;
  var privateDeliveriesUnsubscribe = null;
  var currentPrivateDeliveries = {};
  var connected = false;
  var initError = null;
  var createRoomPromise = null;
  var lastPingWriteAt = 0;
  var lastPingTrailWriteAt = 0;
  var combatEquipmentReconcileTimer = 0;
  var combatEquipmentReconcileBusy = false;
  var combatEquipmentReconcilePending = false;
  var gmAdjustEventSequence = 0;
  var networkPerformance = {
    writes:[], writeBytes:0, roomSnapshots:[], roomSnapshotBytes:0, roomSnapshotMaxBytes:0,
    writeKinds:{},
    roomWatchStarts:0, roomWatchStops:0, activeRoomWatches:0, maxRoomWatches:0,
    duplicateListenerAdds:0, maxApiListeners:0, connectionSubscriptions:0
  };
  var leaveRoomPromise = null;
  var outboxFlushPromise = null;
  var gameplayOutboxFlushPromise = null;
  var tabChannel = null;
  var tabPeers = Object.create(null);
  var tabHeartbeatTimer = 0;
  var tabWasSecondary = false;
  var presenceDisconnectHandles = [];
  var characterSync = {
    status: 'local',
    direction: '',
    reason: '',
    revision: 0,
    characterId: '',
    lastLocalAt: 0,
    lastAttemptAt: 0,
    lastAckAt: 0,
    error: ''
  };
  // Пока игрок прикрепляет героя к комнате, локальный лист является единственным
  // источником истины. Это защищает свежие правки от старого снимка комнаты.
  var characterEntryUpload = null;
  var characterInboundSession = null;

  function now() { return Date.now(); }

  function boundedText(value, limit) {
    var text = String(value == null ? '' : value);
    if (/^(?:data|blob):/i.test(text)) return '';
    return text.slice(0, Math.max(1, Number(limit) || 2000));
  }

  function jsonBytes(value) {
    try { return new Blob([JSON.stringify(value == null ? null : value)]).size; }
    catch (error) { try { return JSON.stringify(value == null ? null : value).length; } catch (error2) { return 0; } }
  }

  function trimPerformanceRows(rows, cutoff) {
    while (rows.length && rows[0].time < cutoff) rows.shift();
  }

  function recordFirebaseWrite(kind, value, payloadKnown) {
    var time=now(),bytes=payloadKnown===false?0:jsonBytes(value);networkPerformance.writes.push({time:time,kind:kind,bytes:bytes});networkPerformance.writeBytes+=bytes;
    networkPerformance.writeKinds[kind]=(networkPerformance.writeKinds[kind]||0)+1;
    trimPerformanceRows(networkPerformance.writes,time-60000);
  }

  function trackedFirebaseWrite(kind, fn, valueIndex) {
    if(valueIndex==null)valueIndex=1;
    return function () {
      if (!tabCanWrite()) return Promise.reject(roomError('Эта сессия управляется другой вкладкой. Перехватите управление перед изменением данных.', 'tab-read-only'));
      recordFirebaseWrite(kind,valueIndex>=0&&arguments.length>valueIndex?arguments[valueIndex]:null,valueIndex>=0);
      return fn.apply(null, arguments);
    };
  }

  function performanceSnapshot() {
    var time=now();trimPerformanceRows(networkPerformance.writes,time-60000);trimPerformanceRows(networkPerformance.roomSnapshots,time-60000);
    return {
      writesPerMinute:networkPerformance.writes.length,
      writeBytesPerMinute:networkPerformance.writes.reduce(function(sum,row){return sum+row.bytes;},0),
      writeBytesTotal:networkPerformance.writeBytes,
      writeKinds:Object.assign({},networkPerformance.writeKinds),
      roomSnapshotsPerMinute:networkPerformance.roomSnapshots.length,
      roomSnapshotBytes:networkPerformance.roomSnapshotBytes,
      roomSnapshotMaxBytes:networkPerformance.roomSnapshotMaxBytes,
      subscriptions:{
        roomStarts:networkPerformance.roomWatchStarts,roomStops:networkPerformance.roomWatchStops,
        activeRoom:networkPerformance.activeRoomWatches,maxRoom:networkPerformance.maxRoomWatches,
        apiListeners:listeners.length,maxApiListeners:networkPerformance.maxApiListeners,
        duplicateListenerAdds:networkPerformance.duplicateListenerAdds,
        connection:networkPerformance.connectionSubscriptions
      }
    };
  }

  function syncIdentity(character) {
    return {
      characterId: String(character && character.id || ''),
      campaignKey: campaignKeyFor(character),
      revision: Math.max(0, Number(character && character.revision) || 0)
    };
  }

  function appendDiagnosticEvent(event) {
    try {
      var rows = JSON.parse(localStorage.getItem(SYNC_LOG_KEY) || '[]');
      if (!Array.isArray(rows)) rows = [];
      rows.push(event);
      localStorage.setItem(SYNC_LOG_KEY, JSON.stringify(rows.slice(-160)));
    } catch (e) {}
    return event;
  }

  function appendSyncEvent(character, direction, reason, result, error) {
    var session = readSession(), identity = syncIdentity(character);
    var event = {
      time: now(),
      category: 'character-sync',
      uid: String(session && session.uid || auth && auth.currentUser && auth.currentUser.uid || ''),
      roomCode: String(session && session.code || ''),
      characterId: identity.characterId,
      campaignKey: identity.campaignKey,
      direction: direction || '',
      reason: reason || '',
      revision: identity.revision,
      result: result || '',
      error: error ? String(error.message || error).slice(0, 300) : ''
    };
    return appendDiagnosticEvent(event);
  }

  function appendOperationEvent(operationType, operationId, phase, metadata, error) {
    var session = readSession();
    metadata = metadata && typeof metadata === 'object' ? metadata : {};
    return appendDiagnosticEvent({
      time: now(),
      category: 'gameplay-operation',
      uid: String(session && session.uid || auth && auth.currentUser && auth.currentUser.uid || ''),
      roomCode: String(session && session.code || ''),
      operationType: String(operationType || '').slice(0, 40),
      operationId: String(operationId || '').slice(0, 180),
      phase: String(phase || '').slice(0, 40),
      kind: String(metadata.kind || '').slice(0, 60),
      name: String(metadata.name || '').slice(0, 160),
      targetUid: String(metadata.targetUid || '').slice(0, 160),
      targetCount: Math.max(0, Math.min(99, Number(metadata.targetCount) || 0)),
      targetKeys: (Array.isArray(metadata.targetKeys) ? metadata.targetKeys : []).slice(0, 12).map(function (key) {
        return String(key || '').slice(0, 160);
      }),
      damage: Math.max(0, Number(metadata.damage) || 0),
      heal: Math.max(0, Number(metadata.heal) || 0),
      result: String(metadata.result || '').slice(0, 120),
      error: error ? String(error.message || error).slice(0, 300) : ''
    });
  }

  function rememberActionOperation(existing, operationId, timestamp) {
    operationId = String(operationId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 180);
    var source = existing && typeof existing === 'object' ? existing : {};
    var rows = Object.keys(source).filter(function (key) {
      return /^[a-zA-Z0-9_-]{1,180}$/.test(key);
    }).map(function (key) {
      return {key:key,time:Math.max(0,Number(source[key])||0)};
    });
    if (operationId && !rows.some(function (row) { return row.key === operationId; })) {
      rows.push({key:operationId,time:Math.max(1,Number(timestamp)||now())});
    }
    rows.sort(function (a,b) { return b.time-a.time; });
    var result = {};
    rows.slice(0,40).forEach(function (row) { result[row.key]=row.time; });
    return result;
  }

  function beginCombatTurnOperation(combat, operationId, timestamp, uid) {
    combat = combat && typeof combat === 'object' ? combat : {};
    operationId = String(operationId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 180);
    var applied = combat.appliedTurnOperationIds && typeof combat.appliedTurnOperationIds === 'object'
      ? combat.appliedTurnOperationIds
      : {};
    if (operationId && applied[operationId]) return { duplicate:true, combat:combat, operationId:operationId };
    var next = Object.assign({}, combat);
    next.appliedTurnOperationIds = rememberActionOperation(applied, operationId, timestamp);
    next.lastTurnOperation = {
      operationId:operationId,
      uid:String(uid || '').slice(0, 128),
      ts:Math.max(0, Number(timestamp) || 0),
      fromRound:Math.max(1, Number(combat.round) || 1),
      fromTurn:Math.max(0, Number(combat.turnIndex) || 0)
    };
    return { duplicate:false, combat:next, operationId:operationId };
  }

  function combatParticipantIsDead(entry) {
    return !!(entry && entry.zeroHp && String(entry.zeroHp.state || '') === 'dead');
  }

  function combatParticipantIsDefeatedCreature(entry) {
    if (!entry || entry.uid) return false;
    var state = String(entry.zeroHp && entry.zeroHp.state || '');
    var hasHp = entry.hp != null || entry.hpMax != null;
    return (hasHp && Math.max(0, Number(entry.hp == null ? entry.hpMax : entry.hp) || 0) <= 0) || ['awaiting-gm','stabilized','dead'].indexOf(state) >= 0;
  }

  function combatParticipantNeedsRoundOverride(entry) {
    return combatParticipantIsDead(entry) || combatParticipantIsDefeatedCreature(entry);
  }

  function combatParticipantSkipsRound(entry) {
    if (!entry) return true;
    if (entry.skipRounds === true) return true;
    return combatParticipantNeedsRoundOverride(entry) && entry.deadRoundOverride !== true;
  }

  function combatNextRoundIndex(order, fromIndex) {
    order = Array.isArray(order) ? order : [];
    if (!order.length) return -1;
    fromIndex = Math.max(0, Math.min(order.length - 1, Number(fromIndex) || 0));
    for (var offset = 1; offset <= order.length; offset++) {
      var index = (fromIndex + offset) % order.length;
      if (!combatParticipantSkipsRound(order[index])) return index;
    }
    return -1;
  }

  function combatNextRoundState(order, fromIndex, currentRound, skipExpiredSummons) {
    order = Array.isArray(order) ? order : [];
    if (!order.length) return {index:-1,round:Math.max(1,Number(currentRound)||1),startsNewRound:false};
    fromIndex = Math.max(0, Math.min(order.length - 1, Number(fromIndex) || 0));
    currentRound = Math.max(1, Number(currentRound) || 1);
    for (var offset = 1; offset <= order.length; offset++) {
      var index = (fromIndex + offset) % order.length, startsNewRound = index <= fromIndex, candidateRound = currentRound + (startsNewRound ? 1 : 0), entry = order[index];
      if (combatParticipantSkipsRound(entry)) continue;
      if (skipExpiredSummons && Number(entry && entry.summonExpiresRound) > 0 && Number(entry.summonExpiresRound) <= candidateRound) continue;
      return {index:index,round:candidateRound,startsNewRound:startsNewRound};
    }
    return {index:-1,round:currentRound,startsNewRound:false};
  }

  function beginCombatActionOperation(combat, operationId, timestamp, uid, phase) {
    combat = combat && typeof combat === 'object' ? combat : {};
    operationId = String(operationId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 180);
    var applied = combat.appliedActionOperationIds && typeof combat.appliedActionOperationIds === 'object'
      ? combat.appliedActionOperationIds
      : {};
    if (operationId && applied[operationId]) return {duplicate:true,combat:combat,operationId:operationId};
    var next = Object.assign({}, combat);
    next.appliedActionOperationIds = rememberActionOperation(applied, operationId, timestamp);
    next.lastActionOperation = {
      operationId:operationId,
      uid:String(uid || '').slice(0, 128),
      phase:String(phase || '').slice(0, 24),
      ts:Math.max(0, Number(timestamp) || 0)
    };
    return {duplicate:false,combat:next,operationId:operationId};
  }

  function setCharacterSync(status, character, direction, reason, error) {
    var identity = syncIdentity(character), timestamp = now();
    characterSync.status = status;
    characterSync.direction = direction || characterSync.direction || '';
    characterSync.reason = reason || characterSync.reason || '';
    characterSync.revision = identity.revision || characterSync.revision || 0;
    characterSync.characterId = identity.characterId || characterSync.characterId || '';
    characterSync.error = error ? String(error.message || error).slice(0, 300) : '';
    if (status === 'local') characterSync.lastLocalAt = timestamp;
    if (status === 'sending') characterSync.lastAttemptAt = timestamp;
    if (status === 'synced') characterSync.lastAckAt = timestamp;
  }

  function cloneCharacterSync() {
    return JSON.parse(JSON.stringify(characterSync));
  }

  function syncOutbox() {
    return w.ZargotaSyncOutbox || null;
  }

  function gameplayOutbox() {
    return w.ZargotaGameplayOutbox || null;
  }

  function gameplayOperationSnapshot(type, operationId) {
    var snapshot = api.getSnapshot();
    snapshot.queuedOperation = {
      type: String(type || ''),
      operationId: String(operationId || ''),
      queued: true
    };
    return snapshot;
  }

  function queueGameplayOperation(type, operationId, payload) {
    var store = gameplayOutbox(), session = readSession();
    if (!store || !session || !auth || !auth.currentUser || !tabCanWrite()) return {ok:false,skipped:true};
    return store.enqueue({
      type:type,
      operationId:operationId,
      roomCode:session.code,
      uid:auth.currentUser.uid,
      role:session.role,
      tabId:sessionTabId(),
      payload:payload,
      createdAt:now()
    });
  }

  function removeGameplayOperation(operationId) {
    var store = gameplayOutbox();
    return !store || store.remove(operationId);
  }

  function markGameplayOperationError(operationId, error) {
    var store = gameplayOutbox();
    return !store || store.markError(operationId, error);
  }

  function terminalGameplayError(error) {
    var code = String(error && error.code || '');
    return [
      'room-required','room-not-found','player-missing','member-required','master-only',
      'delivery-title-required','delivery-image-large','character-missing',
      'ability-exhausted','combat-zero-hp','combat-status-blocked','combat-not-turn','combat-action-spent','hero-incapacitated','spell-learning-invalid','spell-already-learned',
      'spell-invalid','spell-not-owned','spell-not-learned','spell-not-prepared','spell-disabled-until-rest'
    ].indexOf(code) >= 0 || code.indexOf('permission-denied') >= 0;
  }

  function flushGameplayOutbox() {
    if (gameplayOutboxFlushPromise) return gameplayOutboxFlushPromise;
    var store = gameplayOutbox(), session = readSession();
    if (!store || !connected || !session || !auth || !auth.currentUser || !currentRoom || !tabCanWrite()) {
      return Promise.resolve(api.getSnapshot());
    }
    var entries = store.forSession({
      roomCode:session.code,
      uid:auth.currentUser.uid,
      role:session.role
    });
    if (!entries.length) return Promise.resolve(api.getSnapshot());
    function flushAt(index) {
      if (index >= entries.length || !connected || !tabCanWrite()) return Promise.resolve(api.getSnapshot());
      var entry = entries[index], payload = entry.payload || {}, operation;
      store.markAttempt(entry.operationId);
      appendOperationEvent(entry.type === 'gm-delivery' ? 'gm-delivery' : 'ability-cast', entry.operationId, 'retrying', {
        kind:payload.value && payload.value.kind || payload.details && payload.details.kind || '',
        name:payload.value && payload.value.title || payload.details && payload.details.name || '',
        targetCount:Array.isArray(payload.memberUids) ? payload.memberUids.length : 1
      });
      if (entry.type === 'gm-delivery') {
        operation = api.gmSendDeliveries(payload.memberUids || [], Object.assign({}, payload.value || {}, {
          operationId:entry.operationId,
          fromOutbox:true
        }));
      } else {
        operation = api.requestAction(payload.text || '', 'ability', payload.speakerUid || '', Object.assign({}, payload.details || {}, {
          operationId:entry.operationId,
          fromOutbox:true
        }));
      }
      return Promise.resolve(operation).then(function (snapshot) {
        if (snapshot && snapshot.queuedOperation) {
          store.markError(entry.operationId, 'Connection lost during retry');
          return flushAt(index + 1);
        }
        store.remove(entry.operationId);
        appendOperationEvent(entry.type === 'gm-delivery' ? 'gm-delivery' : 'ability-cast', entry.operationId, 'retry-acked', {
          targetCount:Array.isArray(payload.memberUids) ? payload.memberUids.length : 1
        });
        return flushAt(index + 1);
      }, function (error) {
        store.markError(entry.operationId, error);
        if (terminalGameplayError(error)) store.remove(entry.operationId);
        return flushAt(index + 1);
      });
    }
    gameplayOutboxFlushPromise = flushAt(0).then(function (snapshot) {
      gameplayOutboxFlushPromise = null;
      return snapshot;
    }, function () {
      gameplayOutboxFlushPromise = null;
      return api.getSnapshot();
    });
    return gameplayOutboxFlushPromise;
  }

  function outboxScope(session, characterId) {
    return {
      roomCode:String(session && session.code || ''),
      uid:String(session && session.uid || auth && auth.currentUser && auth.currentUser.uid || ''),
      characterId:String(characterId || '')
    };
  }

  function clearCharacterOutbox(session, characterId) {
    var store = syncOutbox();
    if (!store || !session || characterId == null) return false;
    return store.clearScope(outboxScope(session, characterId));
  }

  function clearLocalUnsynced(characterId) {
    if (!w._zgUnsyncedCharacterIds || characterId == null) return;
    delete w._zgUnsyncedCharacterIds[String(characterId)];
  }

  function queueCharacterSync(character, reason) {
    var store = syncOutbox(), session = readSession();
    if (!store || !session || session.role !== 'player' || !character || character.id == null) return { ok:false, skipped:true };
    if (!tabCanWrite()) return { ok:false, skipped:true, readOnly:true };
    var member = currentRoom && currentRoom.members && currentRoom.members[session.uid];
    if (!member || String(member.characterId || '') !== String(character.id)) return { ok:false, skipped:true };
    var syncReason = String(reason || 'edit');
    var changedFields = /^inventory-/.test(syncReason)
      ? ['inventoryItems','equipItems']
      : /^journal-/.test(syncReason)
        ? ['journalEntries']
        : [];
    var baseFieldSignatures = {};
    var baseFieldValues = {};
    changedFields.forEach(function (field) {
      var roomValue = member.character && member.character[field];
      var value = field === 'journalEntries' ? roomValue : (Array.isArray(roomValue) ? roomValue : []);
      baseFieldSignatures[field] = store.fieldSignature(value);
      baseFieldValues[field] = value;
    });
    var snapshot = characterSnapshot(character);
    snapshot.revision = Math.max(0, Number(character.revision) || 0);
    var queued = store.enqueue({
      roomCode:session.code,
      uid:session.uid,
      characterId:String(character.id),
      campaignKey:campaignKeyFor(character),
      revision:snapshot.revision,
      reason:syncReason,
      baseRoomRevision:Math.max(0, Number(member.character && member.character.revision) || 0),
      baseRoomSignature:store.contentSignature(member.character || {}),
      changedFields:changedFields,
      baseFieldSignatures:baseFieldSignatures,
      baseFieldValues:baseFieldValues,
      snapshot:snapshot,
      updatedAt:now()
    });
    if (queued.ok) {
      setCharacterSync(connected ? 'local' : 'offline', character, 'local→room', reason || 'edit');
      appendSyncEvent(character, 'local→room', reason || 'edit', 'queued');
      emit();
    }
    return queued;
  }

  function flushCharacterOutbox() {
    if (outboxFlushPromise) return outboxFlushPromise;
    var store = syncOutbox(), session = readSession();
    if (!store || !connected || !session || session.role !== 'player' || !auth || !auth.currentUser || !currentRoom || !tabCanWrite()) {
      return Promise.resolve(api.getSnapshot());
    }
    var member = currentRoom.members && currentRoom.members[session.uid];
    if (!member || !member.characterId || !member.character) return Promise.resolve(api.getSnapshot());
    var scope = outboxScope(session, member.characterId);
    var entry = store.peek(scope);
    if (!entry) return Promise.resolve(api.getSnapshot());
    if (!canApplyIncomingCharacter(session, member.character, { allowQueued:true })) return Promise.resolve(api.getSnapshot());
    var currentSignature = store.contentSignature(member.character);
    if (store.matchesApplied && store.matchesApplied(entry, member.character)) {
      if (!store.remove(entry.id)) {
        setCharacterSync('storage-error', entry.snapshot, 'local→room', entry.reason || 'edit', 'Outbox ack could not be persisted');
        appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'outbox-remove-error', 'Outbox ack could not be persisted');
        emit();
        return Promise.resolve(api.getSnapshot());
      }
      clearLocalUnsynced(entry.characterId);
      setCharacterSync('synced', member.character, 'local→room', entry.reason || 'edit');
      appendSyncEvent(member.character, 'local→room', entry.reason || 'edit', 'outbox-already-acked');
      emit();
      return Promise.resolve(api.getSnapshot());
    }
    var hasItemOperations = !!(Array.isArray(entry.inventoryOperations) && store.applyInventoryOperations);
    if (!hasItemOperations && entry.baseRoomSignature && currentSignature !== entry.baseRoomSignature && entry.changedFields && entry.changedFields.length && store.mergeChangedFields) {
      var fieldMerge = store.mergeChangedFields(entry.id, member.character);
      if (fieldMerge && fieldMerge.ok) {
        entry = fieldMerge.entry;
        currentSignature = store.contentSignature(member.character);
        appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'field-merge');
      } else if (fieldMerge && !fieldMerge.conflict) {
        setCharacterSync('storage-error', entry.snapshot, 'local→room', entry.reason || 'edit', fieldMerge.error || 'Outbox field merge could not be persisted');
        appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'outbox-merge-error', fieldMerge.error || 'Outbox field merge could not be persisted');
        emit();
        return Promise.resolve(api.getSnapshot());
      }
    }
    if (!hasItemOperations && entry.baseRoomSignature && currentSignature !== entry.baseRoomSignature) {
      var conflictArchived = !store.recordConflict || store.recordConflict(entry, member.character);
      setCharacterSync('conflict', entry.snapshot, 'local→room', entry.reason || 'edit', 'Room character changed while local edits were queued');
      appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'conflict', 'Room character changed while local edits were queued');
      if (!conflictArchived) appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'conflict-archive-error', 'Both versions remain in room and outbox, but the extra conflict archive could not be saved');
      emit();
      return Promise.resolve(api.getSnapshot());
    }
    store.markAttempt(entry.id);
    var shouldContinue = false;
    outboxFlushPromise = api.syncCharacter(entry.snapshot, {
      prepared:true,
      reason:entry.reason || 'edit',
      changedFields:Array.isArray(entry.changedFields) ? entry.changedFields.slice() : [],
      inventoryOperations:hasItemOperations ? entry.inventoryOperations.slice() : null,
      outboxEntry:entry
    }).then(function (snapshot) {
      var latest = store.peek(scope);
      var ackStored = true;
      if (snapshot && snapshot.characterSync && snapshot.characterSync.status === 'synced') {
        if (!latest || String(latest.id) !== String(entry.id) || Number(latest.updatedAt) <= Number(entry.updatedAt)) {
          if (store.remove(entry.id)) {
            clearLocalUnsynced(entry.characterId);
          } else {
            ackStored = false;
            setCharacterSync('storage-error', entry.snapshot, 'local→room', entry.reason || 'edit', 'Outbox ack could not be persisted');
            appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'outbox-remove-error', 'Outbox ack could not be persisted');
          }
        } else {
          var refreshedMember = currentRoom && currentRoom.members && currentRoom.members[session.uid];
          store.rebase(
            entry.id,
            store.contentSignature(refreshedMember && refreshedMember.character || {}),
            Math.max(0, Number(refreshedMember && refreshedMember.character && refreshedMember.character.revision) || 0),
            refreshedMember && refreshedMember.character
          );
          shouldContinue = true;
        }
        if (ackStored) appendSyncEvent(entry.snapshot, 'local→room', entry.reason || 'edit', 'outbox-ack');
      }
      return snapshot;
    }).then(function (result) {
      outboxFlushPromise = null;
      var remaining = store.peek(scope);
      if (remaining && connected && shouldContinue) return flushCharacterOutbox();
      return result;
    }, function (error) {
      outboxFlushPromise = null;
      return api.getSnapshot();
    });
    return outboxFlushPromise;
  }

  function beginCharacterEntryUpload(session, user, character) {
    characterInboundSession = null;
    characterEntryUpload = {
      code: String(session && session.code || ''), uid: String(user && user.uid || ''),
      characterId: String(character && character.id || ''), campaignKey: campaignKeyFor(character)
    };
  }

  function enableCharacterInbound(session, user, character) {
    characterInboundSession = {
      code: String(session && session.code || ''),
      uid: String(user && user.uid || ''),
      characterId: String(character && character.id || ''),
      campaignKey: campaignKeyFor(character)
    };
  }

  function matchesCharacterIdentity(identity, character) {
    if (!identity || !character) return false;
    var key = campaignKeyFor(character);
    return !!(
      (key && String(key) === String(identity.campaignKey || '')) ||
      String(character.id || '') === String(identity.characterId || '')
    );
  }

  function isCharacterEntryUpload(session, character) {
    if (!characterEntryUpload || !session) return false;
    if (String(characterEntryUpload.code) !== String(session.code || '') || String(characterEntryUpload.uid) !== String(session.uid || '')) return false;
    if (!character) return characterEntryUpload;
    var key=campaignKeyFor(character);
    return (key && String(key)===String(characterEntryUpload.campaignKey||'')) || String(character.id||'')===String(characterEntryUpload.characterId||'') ? characterEntryUpload : false;
  }

  function canApplyIncomingCharacter(session, character, options) {
    options = options || {};
    if (!session || !character || isCharacterEntryUpload(session, character)) return false;
    if (!currentRoom || String(currentRoom.code || '') !== String(session.code || '')) return false;
    var member = currentRoom.members && currentRoom.members[session.uid];
    if (!member || !member.character || String(member.characterId || '') !== String(character.id || '')) return false;
    if (!options.allowQueued) {
      var store = syncOutbox();
      var pending = store && store.peek(outboxScope(session, member.characterId));
      var localUnsynced = !!(w._zgUnsyncedCharacterIds && w._zgUnsyncedCharacterIds[String(member.characterId)]);
      if (localUnsynced || pending && !(store.matchesApplied && store.matchesApplied(pending, member.character))) return false;
    }
    if (currentRoom.phase !== 'pairing' && currentRoom.phase !== 'character-select') return true;
    if (!characterInboundSession) return false;
    return String(characterInboundSession.code) === String(session.code || '') &&
      String(characterInboundSession.uid) === String(session.uid || '') &&
      matchesCharacterIdentity(characterInboundSession, character);
  }

  function nextCharacterSnapshot(character, member, user, source, prepared) {
    var snapshot = prepared ? JSON.parse(JSON.stringify(character || {})) : characterSnapshot(character);
    var localRevision = Math.max(0, Number(character && character.revision) || 0);
    var roomRevision = Math.max(0, Number(member && member.character && member.character.revision) || 0);
    snapshot.revision = Math.max(localRevision, roomRevision) + 1;
    snapshot.updatedAt = firebase.serverTimestamp();
    snapshot.updatedBy = String(user && user.uid || '');
    snapshot.source = source || 'edit';
    return snapshot;
  }

  function equipmentBonusTotals(value) {
    value = value && typeof value === 'object' ? value : {};
    var stats = value.statBonuses && typeof value.statBonuses === 'object' ? value.statBonuses : {};
    return {
      acBonus:Number(value.acBonus) || 0,
      hpBonus:Number(value.hpBonus) || 0,
      speedBonus:Number(value.speedBonus) || 0,
      initiativeBonus:Number(value.initiativeBonus) || 0,
      statBonuses:{
        str:Number(stats.str) || 0,dex:Number(stats.dex) || 0,int:Number(stats.int) || 0,
        cha:Number(stats.cha) || 0,per:Number(stats.per) || 0,con:Number(stats.con) || 0
      }
    };
  }

  function applyEquipmentDerivedSnapshot(current, snapshot) {
    current = current && typeof current === 'object' ? Object.assign({}, current) : {};
    snapshot = snapshot && typeof snapshot === 'object' ? snapshot : {};
    var hadPrevious = !!(current.equipmentBonuses && typeof current.equipmentBonuses === 'object');
    var previous = equipmentBonusTotals(current.equipmentBonuses);
    var next = equipmentBonusTotals(snapshot.equipmentBonuses);
    var previousHpMax = Math.max(0, Number(current.hpMax) || 0);
    var nextHpMax = hadPrevious
      ? Math.max(1, previousHpMax + next.hpBonus - previous.hpBonus)
      : Math.max(1, Number(snapshot.hpMax) || previousHpMax || 1);
    var hpDelta = nextHpMax - previousHpMax;
    current.hpMax = nextHpMax;
    current.hpCur = Math.max(0, Math.min(nextHpMax, (Number(current.hpCur) || 0) + hpDelta));
    current.ac = hadPrevious ? (Number(current.ac) || 0) + next.acBonus - previous.acBonus : Number(snapshot.ac) || 0;
    current.initiative = hadPrevious ? (Number(current.initiative) || 0) + next.initiativeBonus - previous.initiativeBonus : Number(snapshot.initiative) || 0;
    current.speed = Math.max(0, hadPrevious ? (Number(current.speed) || 0) + next.speedBonus - previous.speedBonus : Number(snapshot.speed) || 0);
    if (hadPrevious) {
      var stats = current.stats && typeof current.stats === 'object' ? Object.assign({}, current.stats) : {};
      Object.keys(next.statBonuses).forEach(function (key) {
        var value = stats[key], delta = next.statBonuses[key] - previous.statBonuses[key];
        if (value && typeof value === 'object') {
          value = Object.assign({}, value);
          value.cur = (Number(value.cur) || 0) + delta;
          stats[key] = value;
        } else {
          stats[key] = (Number(value) || 0) + delta;
        }
      });
      current.stats = stats;
    } else if (snapshot.stats && typeof snapshot.stats === 'object') {
      current.stats = JSON.parse(JSON.stringify(snapshot.stats));
    }
    current.weaponProfiles = Array.isArray(snapshot.weaponProfiles) ? snapshot.weaponProfiles.slice(0, 12) : [];
    current.equipmentBonuses = snapshot.equipmentBonuses && typeof snapshot.equipmentBonuses === 'object'
      ? JSON.parse(JSON.stringify(snapshot.equipmentBonuses))
      : next;
    return current;
  }

  function pointInPolygon(x, y, points) {
    var inside = false;
    points = Array.isArray(points) ? points : [];
    for (var i = 0, j = points.length - 1; i < points.length; j = i++) {
      var a = points[i], b = points[j];
      if (((a.y > y) !== (b.y > y)) && (x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 0.00001) + a.x)) inside = !inside;
    }
    return inside;
  }

  function movementCells(scene, fromX, fromY, toX, toY) {
    scene = scene || {};
    var width = Math.max(1, Number(scene.boardWidth) || 32);
    var height = Math.max(1, Number(scene.boardHeight) || 20);
    var dx = Math.abs(Number(toX) - Number(fromX)) * width / 100;
    var dy = Math.abs(Number(toY) - Number(fromY)) * height / 100;
    return Math.max(0, Math.ceil(Math.max(dx, dy) - 0.001));
  }

  function combatRangeCells(value) {
    var text = String(value || '').toLowerCase();
    if (/касани|ближн/.test(text) && !/\d/.test(text)) return 1;
    var matches = text.match(/\d+(?:[.,]\d+)?/g);
    if (!matches || !matches.length) return 1;
    return Math.max(1, Math.floor(Math.max.apply(Math, matches.map(function (item) { return Number(item.replace(',', '.')) || 0; }))));
  }

  function combatTokenSources(room) {
    var sources = [];
    if (room && room.scene && Array.isArray(room.scene.tokens)) sources = sources.concat(room.scene.tokens);
    Object.keys(room && room.zones || {}).forEach(function (zoneId) {
      var zone = room.zones[zoneId];
      if (zone && Array.isArray(zone.tokens)) sources = sources.concat(zone.tokens);
    });
    return sources;
  }

  function combatEntryToken(room, entry) {
    return combatTokenSources(room).filter(function (token) {
      if (!token || !entry) return false;
      if (entry.tokenId && String(token.id) === String(entry.tokenId)) return true;
      return entry.uid && token.type === 'hero' && String(token.memberUid) === String(entry.uid);
    })[0] || null;
  }

  function combatEntryDistance(room, attacker, target) {
    var from = combatEntryScenePoint(room, attacker), to = combatEntryScenePoint(room, target);
    if (!from || !to) return null;
    return movementCells(room.scene || {}, from.x, from.y, to.x, to.y);
  }

  function combatEntryScenePoint(room, entry) {
    var direct=entry&&entry.scenePoint,token=direct?null:combatEntryToken(room,entry);
    if(!direct&&!token)return null;
    var x=direct&&direct.x!=null?Number(direct.x):token&&Number(token.x),y=direct&&direct.y!=null?Number(direct.y):token&&Number(token.y);
    if(!isFinite(x)||!isFinite(y))return null;
    return{x:Math.max(0,Math.min(100,x)),y:Math.max(0,Math.min(100,y))};
  }

  function combatEntryPoint(room, entry) {
    var point=combatEntryScenePoint(room,entry),scene = room && room.scene || {};
    if (!point) return null;
    return { x:point.x * Math.max(1, Number(scene.boardWidth) || 32) / 100, y:point.y * Math.max(1, Number(scene.boardHeight) || 20) / 100 };
  }

  function combatAreaContains(room, shape, originEntry, anchorEntry, targetEntry, length, width) {
    var origin=combatEntryPoint(room,originEntry),anchor=combatEntryPoint(room,anchorEntry),target=combatEntryPoint(room,targetEntry);
    if(!anchor||!target)return false;length=Math.max(.5,Number(length)||1);width=Math.max(.5,Number(width)||1);
    if(shape==='circle'){var cx=target.x-anchor.x,cy=target.y-anchor.y;return Math.sqrt(cx*cx+cy*cy)<=length+.001;}
    if(shape==='square')return Math.abs(target.x-anchor.x)<=Math.max(.25,width/2)+.001&&Math.abs(target.y-anchor.y)<=Math.max(.25,width/2)+.001;
    if(!origin)return false;var dx=anchor.x-origin.x,dy=anchor.y-origin.y,mag=Math.sqrt(dx*dx+dy*dy);if(!mag)return false;dx/=mag;dy/=mag;
    var tx=target.x-origin.x,ty=target.y-origin.y,along=tx*dx+ty*dy,side=Math.abs(tx*(-dy)+ty*dx);if(along<-.001||along>length+.001)return false;
    return shape==='cone'?side<=along*Math.tan(Math.PI/6)+.35:side<=width/2+.35;
  }

  function combatDamageTraits(value) {
    if (!Array.isArray(value)) value = value ? [value] : [];
    return value.map(function (item) { return String(item && (item.name || item.type || item.value) || item || '').trim().toLowerCase(); }).filter(Boolean);
  }

  function combatHasDamageTrait(list, damageType) {
    var needle = String(damageType || '').trim().toLowerCase();
    if (!needle) return false;
    return combatDamageTraits(list).some(function (item) { return item === needle || item.indexOf(needle) >= 0 || needle.indexOf(item) >= 0; });
  }

  function combatNumber(value, fallback) {
    if (typeof value === 'number' && isFinite(value)) return value;
    var match = String(value == null ? '' : value).match(/-?\d+(?:[.,]\d+)?/);
    var parsed = match ? Number(match[0].replace(',', '.')) : Number(fallback);
    return isFinite(parsed) ? parsed : 0;
  }

  function applyVitalsDomainOperation(state, operation) {
    state=state||{};operation=operation||{};
    var hpMax=Math.max(0,combatNumber(state.hpMax,0)),beforeHp=Math.max(0,combatNumber(state.hp==null?state.hpCur:state.hp,0)),beforeTempHp=Math.max(0,combatNumber(state.tempHp,0));
    var damage=Math.max(0,combatNumber(operation.damage,0)),heal=Math.max(0,combatNumber(operation.heal,0)),absorbed=Math.min(beforeTempHp,damage),hpDamage=Math.max(0,damage-absorbed);
    var tempHp=Math.max(0,beforeTempHp-absorbed),afterDamage=Math.max(0,beforeHp-hpDamage),healCap=hpMax||afterDamage+heal;
    if(operation.preserveOverMax)healCap=Math.max(beforeHp,healCap);
    var hp=heal?Math.min(healCap,afterDamage+heal):afterDamage;
    if(operation.setTempHp!=null){
      var tempLimit=hpMax?Math.floor(hpMax*.5):9999;
      tempHp=Math.min(tempLimit,Math.max(0,combatNumber(operation.setTempHp,0)));
    }
    return{hp:hp,hpMax:hpMax,tempHp:tempHp,beforeHp:beforeHp,beforeTempHp:beforeTempHp,damage:damage,heal:heal,absorbed:absorbed,hpDamage:hpDamage,reachedZero:beforeHp>0&&hp===0,changed:hp!==beforeHp||tempHp!==beforeTempHp};
  }

  function applyStatusDomainOperation(state, operation) {
    state=state||{};operation=operation||{};
    var key=String(operation.statusKey||operation.key||'').toLowerCase(),enable=operation.enable!==false;
    var statuses=Array.isArray(state.statuses)?state.statuses.slice():[],effects=Array.isArray(state.statusEffects)?state.statusEffects.slice():[];
    function statusKey(value){return String(typeof value==='string'?value:value&&(value.statusKey||value.key||value.id)||'').toLowerCase();}
    var active=statuses.some(function(status){return statusKey(status)===key;});
    if(!enable){
      statuses=statuses.filter(function(status){return statusKey(status)!==key;});
      effects=effects.filter(function(effect){return statusKey(effect)!==key;});
    }else{
      if(!active)statuses.push(key);
      if(operation.effect&&typeof operation.effect==='object'){
        var sourceId=String(operation.effect.sourceId||'');
        effects=effects.filter(function(effect){return !effect||statusKey(effect)!==key||(sourceId&&String(effect.sourceId||'')!==sourceId);});
        effects.push(Object.assign({},operation.effect,{statusKey:key}));
      }
    }
    return{statuses:statuses,statusEffects:effects,enabled:enable,changed:enable?!active||!!operation.effect:active};
  }

  function normalizeStatusDurationUnit(value, fallback) {
    value=String(value||fallback||'manual').toLowerCase();
    return ['rounds','minutes','hours','days','manual','concentration'].indexOf(value)>=0?value:'manual';
  }

  function stableStatusEffectId(effect, key) {
    effect=effect&&typeof effect==='object'?effect:{};
    var provided=String(effect.effectId||'').replace(/[^a-zA-Z0-9:_-]/g,'').slice(0,160);
    if(provided)return provided;
    key=String(key||'status').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40)||'status';
    var source=String(effect.sourceId||'legacy:'+key).slice(0,160),identity=key+'|'+source,hash=2166136261;
    for(var index=0;index<identity.length;index+=1){hash^=identity.charCodeAt(index);hash=Math.imul(hash,16777619);}
    return'status-'+key+'-'+('00000000'+(hash>>>0).toString(16)).slice(-8);
  }

  function normalizeStatusEffectInput(effect, key, label) {
    effect=effect&&typeof effect==='object'?effect:{};
    var rawDuration=effect.durationValue!=null?effect.durationValue:(effect.duration!=null?effect.duration:(effect.remainingRounds!=null?effect.remainingRounds:effect.remaining));
    var duration=Math.max(0,Math.min(999,Math.floor(Number(rawDuration)||0)));
    var unit=normalizeStatusDurationUnit(effect.durationUnit||effect.unit,duration?'rounds':'manual');
    if(unit==='manual'||unit==='concentration')duration=0;
    else if(!duration)duration=1;
    var rawRemaining=unit==='rounds'&&effect.remainingRounds!=null?effect.remainingRounds:effect.remaining;
    var remaining=unit==='manual'||unit==='concentration'?null:Math.max(0,Math.min(duration,Math.floor(Number(rawRemaining==null?duration:rawRemaining)||0)));
    var minuteFactor=unit==='days'?1440:(unit==='hours'?60:(unit==='minutes'?1:0));
    var durationMinutes=minuteFactor?Math.max(1,Math.min(1438560,Math.floor(Number(effect.durationMinutes)||duration*minuteFactor))):null;
    var remainingMinutes=minuteFactor?Math.max(0,Math.min(durationMinutes,Math.floor(Number(effect.remainingMinutes==null?remaining*minuteFactor:effect.remainingMinutes)||0))):null;
    var tickType=['damage','heal'].indexOf(effect.tickType)>=0?effect.tickType:'none';
    var tickDice=effect.tickDice?normalizeCombatFormula(effect.tickDice):'';
    var tickValue=Math.max(0,Math.min(9999,Number(effect.tickValue)||0));
    if(key==='burn'){tickType='damage';tickDice='1d4';tickValue=0;}
    if(key==='poison'||key==='bleed'){tickType='damage';tickDice='';tickValue=1;}
    var sourceId=String(effect.sourceId||'gm-manual:'+key).slice(0,120);
    return{
      effectId:stableStatusEffectId(Object.assign({},effect,{sourceId:sourceId}),key),
      type:'status',statusKey:key,label:String(effect.label||label||key).slice(0,60),value:String(effect.value||effect.label||label||key).slice(0,80),
      icon:String(effect.icon||'✦').slice(0,20),color:/^#[0-9a-f]{3,8}$/i.test(String(effect.color||''))?String(effect.color):'#a88b55',
      unit:unit,durationUnit:unit,duration:duration||null,durationValue:duration||null,remaining:remaining,remainingRounds:unit==='rounds'?remaining:null,
      durationMinutes:durationMinutes,remainingMinutes:remainingMinutes,
      sourceId:sourceId,sourceActorKey:String(effect.sourceActorKey||'').slice(0,160),
      stacks:Math.max(1,Math.min(20,Math.floor(Number(effect.stacks)||1))),visibility:effect.visibility==='gm'?'gm':'public',
      acMod:Math.max(-99,Math.min(99,Number(effect.acMod)||0)),attackMod:Math.max(-99,Math.min(99,Number(effect.attackMod)||0)),
      damageMod:Math.max(-99,Math.min(99,Number(effect.damageMod)||0)),speedMod:Math.max(-99,Math.min(99,Number(effect.speedMod)||0)),
      cantAct:!!effect.cantAct,cantMove:!!effect.cantMove,cantReact:!!effect.cantReact,hasDisadvantage:!!effect.hasDisadvantage,attackDisadvantage:!!effect.attackDisadvantage,saveDisadvantage:!!effect.saveDisadvantage,dexSaveDisadvantage:!!effect.dexSaveDisadvantage,abilityCheckDisadvantage:!!effect.abilityCheckDisadvantage,grantAdvantageToAttackers:!!effect.grantAdvantageToAttackers,grantMeleeAdvantageToAttackers:!!effect.grantMeleeAdvantageToAttackers,
      consumeOnAttack:!!effect.consumeOnAttack,breakOnDamage:!!effect.breakOnDamage,
      tickType:tickType,tickDice:tickDice,tickValue:tickValue,damageType:String(effect.damageType||'').slice(0,40),
      labelUk:String(effect.labelUk||effect.label||label||key).slice(0,60),resistanceType:String(effect.resistanceType||'').toLowerCase().slice(0,24),
      autoRemove:['never','end_of_turn','save_dc'].indexOf(effect.autoRemove)>=0?effect.autoRemove:'never',
      saveDC:Math.max(0,Math.min(40,Number(effect.saveDC)||0)),saveStat:['str','dex','int','cha','per','con'].indexOf(effect.saveStat)>=0?effect.saveStat:'con'
    };
  }

  function injuryPenaltyPercent(injuries) {
    return Math.min(30, (Array.isArray(injuries) ? injuries : []).slice(0, 4).reduce(function (total, injury) {
      var raw=injury&&injury.hpPenaltyPct;
      return total+Math.max(0,Math.min(10,raw==null?10:Number(raw)||0));
    }, 0));
  }

  function normalizeAbilityTargeting(targeting) {
    targeting=targeting&&typeof targeting==='object'?targeting:null;
    if(!targeting)return null;
    var hasX=targeting.x!==null&&targeting.x!==undefined&&targeting.x!=='',hasY=targeting.y!==null&&targeting.y!==undefined&&targeting.y!=='';
    var tokenId=String(targeting.tokenId||'').slice(0,120),targetKey=String(targeting.targetKey||'').slice(0,160),tokenIds=(Array.isArray(targeting.tokenIds)?targeting.tokenIds:[]).map(function(value){return String(value||'').slice(0,120);}).filter(Boolean).filter(function(value,index,list){return list.indexOf(value)===index;}).slice(0,30),targetKeys=(Array.isArray(targeting.targetKeys)?targeting.targetKeys:[]).map(function(value){return String(value||'').slice(0,160);}).filter(Boolean).filter(function(value,index,list){return list.indexOf(value)===index;}).slice(0,30),targetNames=(Array.isArray(targeting.targetNames)?targeting.targetNames:[]).map(function(value){return String(value||'').slice(0,160);}).slice(0,30);
    if(!targetKey&&targetKeys.length)targetKey=targetKeys[0];if(!tokenId&&tokenIds.length)tokenId=tokenIds[0];
    if(!tokenId&&!targetKey&&!targetKeys.length&&!hasX&&!hasY)return null;
    var mode=['token','point','self'].indexOf(targeting.mode)>=0?targeting.mode:(tokenId||targetKey?'token':'point');
    return{
      mode:mode,
      x:hasX?Math.max(0,Math.min(100,Number(targeting.x)||0)):null,
      y:hasY?Math.max(0,Math.min(100,Number(targeting.y)||0)):null,
      tokenId:tokenId,
      targetKey:targetKey,
      targetName:String(targeting.targetName||'').slice(0,160),
      tokenIds:tokenIds,
      targetKeys:targetKeys,
      targetNames:targetNames,
      tokenType:String(targeting.tokenType||'').slice(0,40),
      distanceCells:Math.max(0,Math.min(200,Number(targeting.distanceCells)||0))
    };
  }

  function applyAbilityUsageDomainOperation(usage, resourceKey, operation) {
    usage=usage&&typeof usage==='object'?Object.assign({},usage):{};operation=operation||{};
    resourceKey=String(resourceKey||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
    var previous=resourceKey&&usage[resourceKey]&&typeof usage[resourceKey]==='object'?usage[resourceKey]:{};
    var previousAvailableAt=Math.max(0,Number(previous.availableAt)||0),operationAt=Math.max(0,Number(operation.at)||0),availabilityReset=!!(operation.resetWhenAvailableAtPassed&&previousAvailableAt&&operationAt>=previousAvailableAt);
    if(availabilityReset)previous={};
    var scopeKey=String(operation.scopeKey||'').slice(0,120),scopeChanged=!!(operation.resetWhenScopeChanges&&scopeKey&&String(previous.scopeKey||'')!==scopeKey);
    if(scopeChanged)previous={};
    var previousMax=Math.max(0,Math.min(99,Number(previous.max)||0)),requestedMax=Math.max(0,Math.min(99,Number(operation.max)||0));
    var max=operation.preserveExistingMax===false&&requestedMax?requestedMax:Math.max(previousMax,requestedMax);
    var previousUsed=Math.max(Math.max(0,Number(previous.used)||0),Math.max(0,Number(operation.minimumUsed)||0));
    previousUsed=Math.min(max||99,previousUsed);
    var used=Math.max(0,Math.min(max||99,previousUsed+(Number(operation.delta)||0)));
    var nextState=Object.assign({},previous,{used:used,max:max});
    var battleScopeKey=String(operation.battleScopeKey||'').slice(0,120),battleMax=Math.max(0,Math.min(99,Number(operation.battleMax)||0)),previousBattleUsed=battleScopeKey&&String(previous.battleScopeKey||'')===battleScopeKey?Math.max(0,Number(previous.battleUsed)||0):0,battleUsed=battleMax?Math.max(0,Math.min(battleMax,previousBattleUsed+(Number(operation.battleDelta)||0))):previousBattleUsed;
    if(scopeKey)nextState.scopeKey=scopeKey;
    if(battleScopeKey){nextState.battleScopeKey=battleScopeKey;nextState.battleUsed=battleUsed;}
    if(operation.scopeKind)nextState.scopeKind=String(operation.scopeKind).slice(0,30);
    if(operation.availableAt!=null&&used>0)nextState.availableAt=Math.max(0,Number(operation.availableAt)||0);
    if(used<=0&&Object.prototype.hasOwnProperty.call(nextState,'availableAt'))delete nextState.availableAt;
    if(operation.updatedAt!=null)nextState.updatedAt=operation.updatedAt;
    if(operation.updatedBy)nextState.updatedBy=String(operation.updatedBy);
    if(resourceKey)usage[resourceKey]=nextState;
    return{usage:usage,state:nextState,resourceKey:resourceKey,previousUsed:previousUsed,used:used,max:max,previousBattleUsed:previousBattleUsed,battleUsed:battleUsed,battleMax:battleMax,changed:!!resourceKey&&(availabilityReset||scopeChanged||used!==previousUsed||battleUsed!==previousBattleUsed||Number(nextState.availableAt||0)!==previousAvailableAt)};
  }

  function combatHeroEntry(room, uid) {
    var combat = room && room.combat, order = combat && Array.isArray(combat.order) ? combat.order : [];
    var index = order.findIndex(function (entry) { return entry && entry.uid === uid; });
    return { combat:combat, order:order, index:index, entry:index >= 0 ? order[index] : null };
  }

  function combatEntryControlledByUid(entry, uid) {
    uid=String(uid||'');
    return !!(entry&&uid&&(String(entry.uid||'')===uid||String(entry.summonedByUid||'')===uid));
  }

  function combatPlayerEntry(room, uid, participantKey) {
    var combat=room&&room.combat,order=combat&&Array.isArray(combat.order)?combat.order:[],key=String(participantKey||'');
    var index=key?order.findIndex(function(entry){return entry&&String(entry.key||'')===key&&combatEntryControlledByUid(entry,uid);}):-1;
    if(index<0)index=order.findIndex(function(entry){return entry&&String(entry.uid||'')===String(uid||'');});
    return{combat:combat,order:order,index:index,entry:index>=0?order[index]:null};
  }

  function combatEntryCurrentHp(entry) {
    if (!entry) return 0;
    return Math.max(0, Number(entry.hp == null ? entry.hpMax : entry.hp) || 0);
  }

  function memberLifeRestriction(room, uid, member) {
    member=member&&typeof member==='object'?member:{};
    var character=member.character&&typeof member.character==='object'?member.character:{},battle=combatHeroEntry(room,uid),entry=battle.entry||{},life=character.deathSaves&&typeof character.deathSaves==='object'?character.deathSaves:(entry.zeroHp&&typeof entry.zeroHp==='object'?entry.zeroHp:{}),state=String(life.state||'').toLowerCase(),outcome=String(life.gmOutcome||'').toLowerCase(),statuses=[]
      .concat(Array.isArray(character.statuses)?character.statuses:[])
      .concat(Array.isArray(character.statusEffects)?character.statusEffects:[]),explicitDead=statuses.some(function(status){return normalizeCombatStatusKey(status)==='dead';}),rawHp=character.hpCur;
    if(rawHp==null&&entry.hp!=null)rawHp=entry.hp;
    var hasHp=rawHp!==null&&rawHp!==undefined&&rawHp!==''&&isFinite(Number(rawHp)),hp=hasHp?Math.max(0,Number(rawHp)||0):null;
    var dead=character.dead===true||character.trueDeath===true||explicitDead||state==='dead'||['death','instant-death','creature-death'].indexOf(outcome)>=0;
    var downed=dead||hp===0||['death-saves','awaiting-gm','stabilized','injury-unconscious'].indexOf(state)>=0||life.unconscious===true;
    return{blocked:downed,dead:dead,hp:hp,state:state};
  }

  function assertMemberCanSubmit(room, uid, member) {
    var restriction=memberLifeRestriction(room,uid,member);
    if(restriction.blocked)throw roomError(restriction.dead?'Мёртвый герой не может подавать заявки.':'Сражённый герой не может двигаться или действовать.','hero-incapacitated');
    return restriction;
  }

  var COMBAT_STATUS_ALIASES={
    'оглушён':'stun','оглушен':'stun','горит':'burn','отравлен':'poison','заморожен':'freeze','страх':'fear','ослеплён':'blind','ослеплен':'blind',
    'опрокинут':'prone','кровотечение':'bleed','магическая немота':'silence','магический якорь':'anchor','очарован':'charm','подчинён':'dominate',
    'подчинен':'dominate','паралич':'paralyze','обездвижен':'restrain','замедлен':'slow','проклят':'curse','истощён':'exhausted','истощен':'exhausted',
    'невидим':'invisible','регенерация':'regen','защитный щит':'shield','ярость':'rage','полёт':'fly','полет':'fly','замешательство':'confusion'
  };
  function normalizeCombatStatusKey(status) {
    var raw=typeof status==='string'?status:status&&(status.key||status.statusKey||status.id)||'';
    var key=String(raw||'').trim().toLowerCase();
    return COMBAT_STATUS_ALIASES[key]||key;
  }

  function sanitizeAbilityStatusKeys(values, maximum) {
    var result=[];maximum=Math.max(0,Math.min(12,Number(maximum)||12));
    (Array.isArray(values)?values:[]).forEach(function(value){
      var key=normalizeCombatStatusKey(value);if(!key||key==='dead'||key.length>48||result.indexOf(key)>=0||result.length>=maximum)return;
      result.push(key);
    });
    return result;
  }

  function combatAutomationPrescribedStatusKeys(ability) {
    try {
      var automation=w&&w.ZargotaSpellAutomation;
      return automation&&typeof automation.prescribedStatusKeys==='function'?sanitizeAbilityStatusKeys(automation.prescribedStatusKeys(ability),6):[];
    } catch (error) { return []; }
  }

  function collectActiveStatusEffects(source, options) {
    source=source&&typeof source==='object'?source:{};options=options&&typeof options==='object'?options:{};
    var includeHidden=options.includeHidden!==false,effects=[],keys=[],byKey={},rawByKey={},levelsByKey={},reservedKeys={},identities={};
    var structured=[]
      .concat(Array.isArray(source.statusEffects)?source.statusEffects:[])
      .concat((Array.isArray(source.tempEffects)?source.tempEffects:[]).filter(function(effect){return effect&&effect.type==='status';}));
    structured.forEach(function(effect){
      if(!effect||typeof effect!=='object'||(effect.type&&effect.type!=='status'))return;
      var key=normalizeCombatStatusKey(effect);if(!key)return;
      reservedKeys[key]=true;
      var unit=normalizeStatusDurationUnit(effect.durationUnit||effect.unit,effect.remainingRounds!=null?'rounds':'manual');
      var remaining=unit==='rounds'&&effect.remainingRounds!=null?Number(effect.remainingRounds):Number(effect.remaining);
      var remainingMinutes=Number(effect.remainingMinutes);
      var inactive=(unit==='rounds'&&Number.isFinite(remaining)&&remaining<=0)
        ||(['minutes','hours','days'].indexOf(unit)>=0&&((Number.isFinite(remainingMinutes)&&remainingMinutes<=0)||(!Number.isFinite(remainingMinutes)&&Number.isFinite(remaining)&&remaining<=0)));
      if(inactive||(!includeHidden&&effect.visibility==='gm'))return;
      var normalized=Object.assign({},effect,{effectId:stableStatusEffectId(effect,key),statusKey:key});
      if(identities[normalized.effectId])return;
      identities[normalized.effectId]=true;effects.push(normalized);
      if(!byKey[key])byKey[key]=normalized;
      var statusLevel=Math.max(1,Math.min(20,Math.floor(Number(normalized.level||normalized.stacks)||1)));
      levelsByKey[key]=key==='bleed'
        ? Math.min(20,(levelsByKey[key]||0)+statusLevel)
        : Math.max(levelsByKey[key]||0,statusLevel);
      if(keys.indexOf(key)<0)keys.push(key);
    });
    (Array.isArray(source.statuses)?source.statuses:[]).forEach(function(status){
      var key=normalizeCombatStatusKey(status);if(!key||reservedKeys[key]||keys.indexOf(key)>=0)return;
      if(!includeHidden&&status&&typeof status==='object'&&status.visibility==='gm')return;
      keys.push(key);rawByKey[key]=status;levelsByKey[key]=Math.max(1,Math.min(20,Math.floor(Number(status&&status.level||status&&status.stacks)||1)));
    });
    return{keys:keys,effects:effects,byKey:byKey,rawByKey:rawByKey,levelsByKey:levelsByKey,reservedKeys:reservedKeys};
  }
  if(typeof w!=='undefined')w.zgCollectActiveStatusEffects=collectActiveStatusEffects;

  function combatStatusKeys(entry) {
    return collectActiveStatusEffects(entry,{includeHidden:true}).keys;
  }

  function combatStatusLevel(entry,key) {
    key=normalizeCombatStatusKey(key);
    return collectActiveStatusEffects(entry,{includeHidden:true}).levelsByKey[key]||0;
  }

  function combatStatusSourceActorKeys(entry,key) {
    key=normalizeCombatStatusKey(key);
    var result=[];
    collectActiveStatusEffects(entry,{includeHidden:true}).effects.forEach(function(effect){
      if(normalizeCombatStatusKey(effect)!==key)return;
      var sourceKey=String(effect.sourceActorKey||'');
      if(sourceKey&&result.indexOf(sourceKey)<0)result.push(sourceKey);
    });
    return result;
  }

  function combatEntryWithRoomStatuses(room, entry) {
    if (!entry || !entry.uid || !room || !room.members || !room.members[entry.uid] || !room.members[entry.uid].character) return entry;
    return Object.assign({}, entry, {
      statuses:Array.isArray(room.members[entry.uid].character.statuses) ? room.members[entry.uid].character.statuses : [],
      statusEffects:Array.isArray(room.members[entry.uid].character.statusEffects) ? room.members[entry.uid].character.statusEffects : (Array.isArray(entry.statusEffects) ? entry.statusEffects : []),
      spellLearningEffects:Array.isArray(room.members[entry.uid].character.spellLearningEffects) ? room.members[entry.uid].character.spellLearningEffects : (Array.isArray(entry.spellLearningEffects) ? entry.spellLearningEffects : [])
    });
  }

  // Ограничения следуют актуальному Мануалу; Arena остаётся только редактором статусов.
  function combatRestrictions(entry) {
    var keys = combatStatusKeys(entry), has = function (key) { return keys.indexOf(key) >= 0; };
    var modifiers = combatStatusModifiers(entry);
    var blocked = { long:false, short:false, reaction:false, movement:false };
    var reasons = [];
    if (has('dead')) {
      blocked.long = blocked.short = blocked.reaction = blocked.movement = true;
      reasons.push('Мёртв: действия, реакции и движение недоступны');
    }
    if (has('paralyze')) {
      blocked.long = blocked.short = blocked.reaction = blocked.movement = true;
      reasons.push('Паралич: действия, реакции и движение недоступны');
    } else if (has('dominate')) {
      blocked.long = blocked.short = blocked.reaction = true;
      reasons.push('Подчинён: собственные действия недоступны');
    } else if (has('freeze')) {
      blocked.long = blocked.short = blocked.movement = true;
      reasons.push('Заморожен: действия и движение недоступны');
    }
    if (has('stun')) {
      blocked.long = blocked.reaction = true;
      reasons.push('Оглушён: долгое действие и реакция недоступны');
    }
    if (has('restrain')) {
      blocked.movement = true;
      reasons.push('Обездвижен: скорость равна 0');
    }
    var exhaustionLevel = combatStatusLevel(entry,'exhausted');
    if (exhaustionLevel >= 2) {
      blocked.reaction = true;
      reasons.push('Истощение II: реакции недоступны');
    }
    if (exhaustionLevel >= 5) {
      blocked.long = blocked.short = blocked.movement = true;
      reasons.push('Истощение V: герой без сознания');
    }
    if (modifiers.cantAct && !has('stun')) {
      if (!blocked.long || !blocked.short) reasons.push('Состояние запрещает действия');
      blocked.long = blocked.short = true;
    }
    if (modifiers.cantMove) {
      if (!blocked.movement) reasons.push('Состояние запрещает движение');
      blocked.movement = true;
    }
    if (modifiers.cantReact) {
      if (!blocked.reaction) reasons.push('Состояние запрещает реакции');
      blocked.reaction = true;
    }
    return { blocked:blocked, slowed:has('slow'), prone:has('prone'), flying:has('fly'), anchored:has('anchor'), reasons:reasons };
  }

  function combatTurnMovement(entry) {
    var restrictions = combatRestrictions(entry);
    if (restrictions.blocked.movement) return 0;
    var base = Math.max(0, Number(entry && entry.economy && entry.economy.movementMax) || 7);
    var modifiers = combatStatusModifiers(entry);
    var slowSpeedMod = modifiers.byKey.slow ? Number(modifiers.byKey.slow.speedMod) || 0 : 0;
    base = Math.max(0, base + modifiers.speedMod - slowSpeedMod);
    if (restrictions.slowed) base = Math.floor(base / 2);
    // Подъём после опрокидывания расходует половину доступного движения.
    if (restrictions.prone) base = Math.floor(base / 2);
    if (combatStatusLevel(entry,'exhausted') >= 2) base = Math.floor(base / 2);
    return base;
  }

  function combatEffectiveHpMax(entry) {
    var base=Math.max(1,combatNumber(entry&&entry.statusBaseHpMax,entry&&entry.hpMax||entry&&entry.baseHpMax||1));
    return combatStatusLevel(entry,'exhausted')>=4?Math.max(1,Math.floor(base/2)):base;
  }

  function combatReconcileStatusHpMax(entry) {
    var next=Object.assign({},entry||{}),level=combatStatusLevel(next,'exhausted');
    var saved=Math.max(0,combatNumber(next.statusBaseHpMax,0)),current=Math.max(1,combatNumber(next.hpMax,1));
    if(level>=4){
      if(!saved)saved=current;
      next.statusBaseHpMax=saved;
      next.hpMax=Math.max(1,Math.floor(saved/2));
      if(next.hp!=null)next.hp=Math.min(next.hpMax,Math.max(0,combatNumber(next.hp,0)));
      if(next.hpCur!=null)next.hpCur=Math.min(next.hpMax,Math.max(0,combatNumber(next.hpCur,0)));
    }else if(saved){
      next.hpMax=saved;
      next.statusBaseHpMax=null;
    }
    return next;
  }

  function combatMovementStatusCheck(room, entry, fromX, fromY, toX, toY) {
    var restrictions=combatRestrictions(entry);
    if(restrictions.blocked.movement)return{allowed:false,reason:restrictions.reasons[0]||'Текущее состояние не позволяет двигаться.'};
    var fearSources=combatStatusSourceActorKeys(entry,'fear');
    if(!fearSources.length)return{allowed:true,reason:''};
    var order=room&&room.combat&&Array.isArray(room.combat.order)?room.combat.order:[],scene=room&&room.scene||{};
    for(var index=0;index<fearSources.length;index+=1){
      var source=order.filter(function(item){return item&&String(item.key||'')===fearSources[index];})[0],point=combatEntryScenePoint(room,source);
      if(!point)continue;
      var before=movementCells(scene,fromX,fromY,point.x,point.y),after=movementCells(scene,toX,toY,point.x,point.y);
      if(after<before)return{allowed:false,reason:'Страх: нельзя добровольно приближаться к источнику'};
    }
    return{allowed:true,reason:''};
  }

  function reconcileCombatEquipmentEntry(entry, character, phase) {
    if (!entry || !character) return entry;
    var next = Object.assign({}, entry);
    var previousHpMax = Math.max(0, combatNumber(entry.hpMax, 0));
    var previousHp = Math.max(0, combatNumber(entry.hp, previousHpMax));
    var missingHp = Math.max(0, previousHpMax - previousHp);
    var nextHpMax = Math.max(1, combatNumber(character.hpMax, previousHpMax || 1));
    var previousEconomy = Object.assign({long:1,short:1,reaction:1,movement:0,movementMax:7}, entry.economy || {});
    var previousAllowance = combatTurnMovement(Object.assign({}, entry, {economy:previousEconomy}));
    var previousRemaining = Math.max(0, combatNumber(previousEconomy.movement, 0));
    var movementSpent = Math.max(0, previousAllowance - previousRemaining);

    next.hpMax = nextHpMax;
    next.hp = Math.max(0, Math.min(nextHpMax, nextHpMax - missingHp));
    next.ac = Math.max(0, combatNumber(character.ac, entry.ac == null ? 10 : entry.ac));
    next.stats = character.stats && typeof character.stats === 'object'
      ? JSON.parse(JSON.stringify(character.stats))
      : {};
    next.mastery = Array.isArray(character.mastery) ? JSON.parse(JSON.stringify(character.mastery)).slice(0, 40) : [];
    next.weaponProfiles = Array.isArray(character.weaponProfiles) ? JSON.parse(JSON.stringify(character.weaponProfiles)).slice(0, 12) : [];
    next.equipmentBonuses = character.equipmentBonuses && typeof character.equipmentBonuses === 'object'
      ? JSON.parse(JSON.stringify(character.equipmentBonuses))
      : {};
    // The member sheet is the durable hero state. Keep its active conditions
    // projected into combat as well; otherwise an empty initiative snapshot can
    // mask states in token/GM UI and combat restrictions until the next turn.
    next.statuses = Array.isArray(character.statuses)
      ? JSON.parse(JSON.stringify(character.statuses)).slice(0, 23)
      : [];
    next.statusEffects = Array.isArray(character.statusEffects)
      ? JSON.parse(JSON.stringify(character.statusEffects)).slice(0, 40)
      : [];
    next.bonus = combatNumber(character.initiative, entry.bonus || 0);
    if (phase === 'initiative' && entry.roll != null) next.total = combatNumber(entry.roll, 0) + next.bonus;

    var nextEconomy = Object.assign({}, previousEconomy, {
      movementMax:Math.max(0, combatNumber(character.speed, previousEconomy.movementMax || 7))
    });
    next.economy = nextEconomy;
    var nextAllowance = combatTurnMovement(next);
    nextEconomy.movement = Math.max(0, nextAllowance - movementSpent);
    return next;
  }

  // Realtime Database removes empty arrays and objects. Comparing the raw
  // projection with JSON.stringify therefore made an idle GM write the same
  // combat object again after every snapshot: [] was written, Firebase removed
  // it, and the next reconciliation restored it. Canonicalize values exactly at
  // this comparison boundary and sort object keys so key order cannot start the
  // same feedback loop either.
  function combatFirebaseComparable(value) {
    if (value == null) return undefined;
    if (Array.isArray(value)) {
      var list = value.map(combatFirebaseComparable);
      while (list.length && list[list.length - 1] === undefined) list.pop();
      if (!list.some(function (item) { return item !== undefined; })) return undefined;
      return list.map(function (item) { return item === undefined ? null : item; });
    }
    if (typeof value === 'object') {
      var object = {};
      Object.keys(value).sort().forEach(function (key) {
        var item = combatFirebaseComparable(value[key]);
        if (item !== undefined) object[key] = item;
      });
      return Object.keys(object).length ? object : undefined;
    }
    return value;
  }

  function combatFirebaseSignature(value) {
    var comparable = combatFirebaseComparable(value);
    return comparable === undefined ? '' : JSON.stringify(comparable);
  }

  function reconcileCombatEquipmentOrder(room, orderOverride) {
    var combat = room && room.combat || {};
    var order = Array.isArray(orderOverride) ? orderOverride : (Array.isArray(combat.order) ? combat.order : []);
    var members = room && room.members || {};
    var changed = false;
    var nextOrder = order.map(function (entry) {
      var member = entry && entry.uid && members[entry.uid];
      if (!entry || entry.kind !== 'hero' || !member || !member.character) return entry;
      var next = reconcileCombatEquipmentEntry(entry, member.character, combat.phase);
      if (combatFirebaseSignature(next) !== combatFirebaseSignature(entry)) changed = true;
      return next;
    });
    return { changed:changed, order:nextOrder };
  }

  function combatStatusEffects(entry) {
    return collectActiveStatusEffects(entry,{includeHidden:true}).effects;
  }

  function combatStatusModifiers(entry) {
    var result={acMod:0,attackMod:0,damageMod:0,speedMod:0,cantAct:false,cantMove:false,cantReact:false,hasDisadvantage:false,attackDisadvantage:false,saveDisadvantage:false,dexSaveDisadvantage:false,abilityCheckDisadvantage:false,grantAdvantageToAttackers:false,grantMeleeAdvantageToAttackers:false,byKey:{}};
    var effects=combatStatusEffects(entry),mechanics=[];
    try{mechanics=typeof w.getStatusMechanics==='function'?w.getStatusMechanics():[];}catch(error){mechanics=[];}
    combatStatusKeys(entry).forEach(function(key){
      key=normalizeCombatStatusKey(key);if(!key||result.byKey[key])return;
      var fallback=(Array.isArray(mechanics)?mechanics:[]).filter(function(rule){return rule&&rule.key===key;})[0]||{};
      var effect=effects.filter(function(item){return item&&normalizeCombatStatusKey(item)===key;})[0]||{};
      var rule=Object.assign({},fallback,effect);
      if(key==='poison'){rule.attackDisadvantage=true;rule.abilityCheckDisadvantage=true;}
      if(rule.enabled===false)return;result.byKey[key]=rule;
      result.acMod+=Number(rule.acMod)||0;result.attackMod+=Number(rule.attackMod)||0;result.damageMod+=Number(rule.damageMod)||0;result.speedMod+=Number(rule.speedMod)||0;
      if(rule.cantAct)result.cantAct=true;if(rule.cantMove)result.cantMove=true;if(rule.cantReact)result.cantReact=true;
      if(rule.hasDisadvantage)result.hasDisadvantage=true;if(rule.attackDisadvantage)result.attackDisadvantage=true;if(rule.saveDisadvantage)result.saveDisadvantage=true;if(rule.dexSaveDisadvantage)result.dexSaveDisadvantage=true;if(rule.abilityCheckDisadvantage)result.abilityCheckDisadvantage=true;if(rule.grantAdvantageToAttackers)result.grantAdvantageToAttackers=true;if(rule.grantMeleeAdvantageToAttackers)result.grantMeleeAdvantageToAttackers=true;
    });
    return result;
  }

  function combatStatusFlagExcept(entry, flag, excludedKeys) {
    excludedKeys=Array.isArray(excludedKeys)?excludedKeys:[];
    var modifiers=combatStatusModifiers(entry),found=false;
    Object.keys(modifiers.byKey).forEach(function(key){
      if(excludedKeys.indexOf(key)<0&&modifiers.byKey[key]&&modifiers.byKey[key][flag])found=true;
    });
    return found;
  }

  function combatAttackStatusContext(room, attacker, target, distance) {
    var attackerModifiers=combatStatusModifiers(attacker),targetModifiers=combatStatusModifiers(target);
    var hasAdvantage=false,hasDisadvantage=combatStatusFlagExcept(attacker,'attackDisadvantage',['fear']);
    var targetKeys=combatStatusKeys(target),attackerKeys=combatStatusKeys(attacker),reasons=[];
    // Страх даёт помеху только рядом с известным источником. Для старого
    // ручного статуса без источника сохраняем безопасное каноническое поведение.
    if(attackerKeys.indexOf('fear')>=0){
      var sources=combatStatusSourceActorKeys(attacker,'fear');
      if(!sources.length||sources.some(function(sourceKey){
        var source=(room&&room.combat&&Array.isArray(room.combat.order)?room.combat.order:[]).filter(function(item){return item&&String(item.key||'')===sourceKey;})[0];
        var sourceDistance=combatEntryDistance(room,attacker,source);
        return sourceDistance==null||sourceDistance<=1;
      }))hasDisadvantage=true;
    }
    if(targetModifiers.grantAdvantageToAttackers&&targetKeys.indexOf('prone')<0)hasAdvantage=true;
    if(targetModifiers.grantMeleeAdvantageToAttackers&&(distance==null||distance<=1))hasAdvantage=true;
    if(targetKeys.indexOf('prone')>=0){
      if(distance==null||distance<=1)hasAdvantage=true;
      else hasDisadvantage=true;
    }
    if(attackerKeys.indexOf('invisible')>=0)hasAdvantage=true;
    if(targetKeys.indexOf('invisible')>=0)hasDisadvantage=true;
    var charmSources=combatStatusSourceActorKeys(attacker,'charm');
    if(charmSources.indexOf(String(target&&target.key||''))>=0)reasons.push('Очарование: нельзя атаковать источник чар');
    return{hasAdvantage:hasAdvantage,hasDisadvantage:hasDisadvantage,blocked:reasons.length>0,reasons:reasons};
  }

  function combatConfusionTarget(room, order, attackerIndex, requestedTargetKey) {
    order=Array.isArray(order)?order:[];
    var attacker=order[attackerIndex];
    if(!attacker||combatStatusKeys(attacker).indexOf('confusion')<0||Math.random()>=.5)return{triggered:false,targetKey:requestedTargetKey};
    var adjacent=order.filter(function(entry,index){
      if(!entry||index===attackerIndex||combatEntryCurrentHp(entry)<=0)return false;
      var distance=combatEntryDistance(room,attacker,entry);
      return distance!=null&&distance<=1;
    });
    if(!adjacent.length)return{triggered:false,targetKey:requestedTargetKey};
    var target=adjacent[Math.min(adjacent.length-1,Math.floor(Math.random()*adjacent.length))];
    return{triggered:true,targetKey:String(target.key||''),targetName:String(target.name||'случайная цель')};
  }

  function combatEntriesAreAllies(actor, target) {
    if(!actor||!target)return false;if(String(actor.key||'')===String(target.key||''))return true;
    var actorEnemy=String(actor.kind||'')==='enemy',targetEnemy=String(target.kind||'')==='enemy';
    return actorEnemy===targetEnemy;
  }

  function combatStatusDamageTraits(target, damageType) {
    var type=String(damageType||'').toLowerCase();
    var frozen=combatStatusKeys(target).indexOf('freeze')>=0;
    var aliases={
      fire:/(?:fire|огн|вогн|плам|полум)/,
      cold:/(?:cold|frost|ice|холод|мороз|льд|криж)/,
      elec:/(?:elec|lightning|shock|молни|электр|блискав)/,
      acid:/(?:acid|кислот)/,
      poison:/(?:poison|venom|яд|отрут)/,
      sound:/(?:sound|sonic|thunder|звук|гром)/
    };
    function sameEnergyType(protectedType){
      protectedType=String(protectedType||'').toLowerCase();if(!protectedType)return false;
      if(protectedType===type||protectedType.indexOf(type)>=0||type.indexOf(protectedType)>=0)return true;
      return Object.keys(aliases).some(function(key){return aliases[key].test(protectedType)&&aliases[key].test(type);});
    }
    var resistance=collectActiveStatusEffects(target,{includeHidden:true}).effects.some(function(effect){return sameEnergyType(effect&&effect.resistanceType);});
    return{vulnerable:!!(frozen&&/(дроб|bludge|звук|sonic|thunder)/.test(type)),resisted:resistance,reason:frozen?'Заморожен':(resistance?'Энергетическая защита':'')};
  }

  function combatSpellZoneContains(room, zone, entry) {
    if(!zone||!entry||String(zone.shape||'circle')!=='circle')return false;
    var point=combatEntryScenePoint(room,entry),center=zone.point&&zone.point.x!=null&&zone.point.y!=null?zone.point:null;if(!point||!center)return false;
    var width=Math.max(1,Number(room&&room.scene&&room.scene.boardWidth)||32),height=Math.max(1,Number(room&&room.scene&&room.scene.boardHeight)||20),dx=(Number(point.x)-Number(center.x))*width/100,dy=(Number(point.y)-Number(center.y))*height/100;
    return Math.sqrt(dx*dx+dy*dy)<=Math.max(.5,Number(zone.radius)||.5)+.001;
  }

  function combatAbilityZoneBlock(room, combat, actor, effect) {
    var isSpell=/^spell-/.test(String(effect&&effect.key||''))||/^spell-/.test(String(effect&&effect.sourceId||''))||String(effect&&effect.kind||'')==='spell';if(!isSpell)return'';
    var round=Math.max(1,Number(combat&&combat.round)||1),zones=Array.isArray(combat&&combat.spellZones)?combat.spellZones:[];
    if(zones.some(function(zone){return zone&&zone.kind==='silence'&&Number(zone.expiresRound||0)>round&&combatSpellZoneContains(room,zone,actor);} ))return'Зона магической тишины запрещает произносить заклинания.';
    return'';
  }

  function combatAbilityStatusBlock(actor, effect, targets) {
    effect=effect&&typeof effect==='object'?effect:{};targets=Array.isArray(targets)?targets:[];
    var actorKeys=combatStatusKeys(actor),isSpell=/^spell-/.test(String(effect.key||''))||/^spell-/.test(String(effect.sourceId||''))||String(effect.kind||'')==='spell';
    if(isSpell&&actorKeys.indexOf('silence')>=0)return'Магическая немота запрещает применять заклинания.';
    if(isSpell&&combatStatusLevel(actor,'exhausted')>=4)return'Истощение IV запрещает применять заклинания.';
    if(isSpell&&String(effect.damageType||'').toLowerCase()==='elec'&&actorKeys.indexOf('electric-spell-lock')>=0)return'Электрический канал перегружен до конца следующего хода.';
    var movementText=String(effect.name||'')+' '+String(effect.description||effect.text||'');
    var magicalMovement=effect.movementKind==='magical'||sanitizeAbilityStatusKeys(effect.statuses,12).indexOf('fly')>=0||(effect.effectKind==='movement'&&(isSpell||/телеп|магич|портал|сквозь.?тень|пол[её]т/i.test(movementText)));
    if(magicalMovement&&actorKeys.indexOf('anchor')>=0)return'Магический якорь запрещает магическое перемещение.';
    if(magicalMovement&&targets.some(function(target){return combatStatusKeys(target).indexOf('anchor')>=0;}))return'Магический якорь цели запрещает магическое перемещение.';
    return'';
  }

  function combatStatusEffectForKey(key, options) {
    options=options&&typeof options==='object'?options:{};
    var rule={};
    try {
      var mechanics=typeof w.getStatusMechanics==='function'?w.getStatusMechanics():[];
      rule=(Array.isArray(mechanics)?mechanics:[]).filter(function(item){return item&&item.key===key;})[0]||{};
    } catch (error) { rule={}; }
    var explicitDuration=options.durationValue!=null||options.duration!=null||options.remainingRounds!=null||options.remaining!=null;
    var input=Object.assign({},rule,options,{
      durationUnit:options.durationUnit||options.unit||(explicitDuration?'rounds':rule.durationUnit||rule.unit),
      tickType:options.tickType||rule.tickType||rule.startOfTurnEffect||'none',
      tickDice:options.tickDice!=null?options.tickDice:(rule.tickDice!=null?rule.tickDice:rule.startOfTurnDice),
      tickValue:options.tickValue!=null?options.tickValue:(rule.tickValue!=null?rule.tickValue:rule.startOfTurnValue)
    });
    var normalized=normalizeStatusEffectInput(input,key,options.label||rule.label||key);
    normalized.unit=normalized.duration?'rounds':(options.concentration?'concentration':'manual');
    normalized.durationUnit=normalized.unit;
    normalized.concentration=!!options.concentration;
    return normalized;
  }

  function combatRollMode(requested, hasAdvantage, hasDisadvantage) {
    var mode=['advantage','disadvantage'].indexOf(requested)>=0?requested:'normal';
    if(mode==='advantage')hasAdvantage=true;
    if(mode==='disadvantage')hasDisadvantage=true;
    if(hasAdvantage&&hasDisadvantage)return'normal';
    if(hasAdvantage)return'advantage';
    if(hasDisadvantage)return'disadvantage';
    return'normal';
  }

  function combatStatusRollMode(entry, statKey, rollKind, requested, context) {
    var modifiers=combatStatusModifiers(entry),exhaustion=combatStatusLevel(entry,'exhausted'),disadvantage=false;
    if(rollKind==='attack')disadvantage=modifiers.hasDisadvantage||modifiers.attackDisadvantage||exhaustion>=3;
    else if(rollKind==='save')disadvantage=modifiers.hasDisadvantage||modifiers.saveDisadvantage||(statKey==='dex'&&modifiers.dexSaveDisadvantage)||exhaustion>=3;
    else{
      context=context&&typeof context==='object'?context:{};
      disadvantage=modifiers.hasDisadvantage||combatStatusFlagExcept(entry,'abilityCheckDisadvantage',['fear','charm'])||exhaustion>=1;
      var fearSources=combatStatusSourceActorKeys(entry,'fear'),charmSources=combatStatusSourceActorKeys(entry,'charm'),target=context.target||null;
      if(combatStatusKeys(entry).indexOf('fear')>=0&&(!fearSources.length||fearSources.some(function(sourceKey){
        var source=(context.room&&context.room.combat&&Array.isArray(context.room.combat.order)?context.room.combat.order:[]).filter(function(item){return item&&String(item.key||'')===sourceKey;})[0],distance=combatEntryDistance(context.room,entry,source);
        return distance==null||distance<=1;
      })))disadvantage=true;
      if(target&&charmSources.indexOf(String(target.key||''))>=0)disadvantage=true;
    }
    return combatRollMode(requested||'normal',false,disadvantage);
  }

  function rollCombatStatusD20(entry, statKey, rollKind, requested, context) {
    var mode=combatStatusRollMode(entry,statKey,rollKind,requested,context),first=rollDie(20),second=mode==='normal'?null:rollDie(20);
    var natural=second==null?first:(mode==='advantage'?Math.max(first,second):Math.min(first,second));
    return{natural:natural,rolls:second==null?[first]:[first,second],mode:mode};
  }

  function queueCombatEntryState(room, updates, entry, includeVitals, options) {
    if (!entry) return;
    options = options && typeof options === 'object' ? options : {};
    var writeMember = options.writeMember !== false;
    var writeScene = options.writeScene !== false;
    var statuses = Array.isArray(entry.statuses) ? entry.statuses : [];
    var statusEffects = Array.isArray(entry.statusEffects) ? entry.statusEffects : [];
    function write(path) {
      updates[path+'/statuses'] = statuses;
      updates[path+'/statusEffects'] = statusEffects;
      updates[path+'/zeroHp'] = entry.zeroHp || null;
      if (includeVitals) {
        updates[path+'/hp'] = Math.max(0, combatNumber(entry.hp, 0));
        updates[path+'/tempHp'] = Math.max(0, combatNumber(entry.tempHp, 0));
        updates[path+'/hpMax'] = Math.max(0, combatNumber(entry.hpMax, 0));
        updates[path+'/statusBaseHpMax'] = Math.max(0, combatNumber(entry.statusBaseHpMax, 0)) || null;
      }
    }
    if (writeMember && entry.uid && room && room.members && room.members[entry.uid]) {
      updates['members/'+entry.uid+'/character/statuses'] = statuses;
      updates['members/'+entry.uid+'/character/statusEffects'] = statusEffects;
      updates['members/'+entry.uid+'/character/deathSaves'] = entry.zeroHp || null;
      if (includeVitals) {
        updates['members/'+entry.uid+'/character/hpCur'] = Math.max(0, combatNumber(entry.hp, 0));
        updates['members/'+entry.uid+'/character/tempHp'] = Math.max(0, combatNumber(entry.tempHp, 0));
        updates['members/'+entry.uid+'/character/hpMax'] = Math.max(0, combatNumber(entry.hpMax, 0));
        updates['members/'+entry.uid+'/character/statusBaseHpMax'] = Math.max(0, combatNumber(entry.statusBaseHpMax, 0)) || null;
      }
    }
    var sceneTokenId=String(entry.tokenId||entry.uid&&('hero-'+entry.uid)||'');
    if (!writeScene || !sceneTokenId || !room) return;
    (room.scene && Array.isArray(room.scene.tokens) ? room.scene.tokens : []).forEach(function (token, index) {
      if (token && String(token.id) === sceneTokenId) write('scene/tokens/'+index);
    });
    Object.keys(room.zones || {}).forEach(function (zoneId) {
      var tokens = room.zones[zoneId] && room.zones[zoneId].tokens || [];
      tokens.forEach(function (token, index) {
        if (token && String(token.id) === sceneTokenId) write('zones/'+zoneId+'/tokens/'+index);
      });
    });
  }

  function rollDie(sides) { return Math.floor(Math.random() * Math.max(2, Number(sides) || 4)) + 1; }

  function combatZeroHpState(previous, source, stamp) {
    previous=previous&&typeof previous==='object'?previous:{};
    var state=String(previous.state||'death-saves');
    if(['death-saves','awaiting-gm','stabilized','dead'].indexOf(state)<0)state='death-saves';
    return {
      pending:state==='death-saves'||state==='awaiting-gm',
      state:state,
      successes:Math.max(0,Math.min(4,Math.floor(Number(previous.successes)||0))),
      failures:Math.max(0,Math.min(4,Math.floor(Number(previous.failures)||0))),
      reachedAt:Math.max(0,Number(previous.reachedAt)||Number(stamp)||now()),
      source:String(previous.source||source||'').slice(0,160),
      lastRoll:previous.lastRoll==null?null:Math.max(1,Math.min(2,Math.floor(Number(previous.lastRoll)||1))),
      lastCoin:['life','death'].indexOf(previous.lastCoin)>=0?previous.lastCoin:'',
      lastRollRound:Math.max(0,Math.floor(Number(previous.lastRollRound)||0)),
      lastOutcome:String(previous.lastOutcome||'').slice(0,40),
      forcedNextCoin:['life','death'].indexOf(previous.forcedNextCoin)>=0?previous.forcedNextCoin:'',
      unconsciousHours:Math.max(0,Math.min(8,Math.floor(Number(previous.unconsciousHours)||0))),
      gmOutcome:String(previous.gmOutcome||'').slice(0,40),
      updatedAt:Math.max(0,Number(previous.updatedAt)||Number(stamp)||now())
    };
  }

  function syncCombatZeroHp(entry, beforeHp, source, stamp) {
    if (!entry) return entry;
    var currentHp=Math.max(0,combatNumber(entry.hp,0)),previousHp=Math.max(0,combatNumber(beforeHp,currentHp));
    if(currentHp>0){entry.zeroHp=null;return entry;}
    if(previousHp>0||!entry.zeroHp){
      entry.zeroHp=combatZeroHpState(null,source,stamp);
      if(!entry.uid){entry.zeroHp.state='awaiting-gm';entry.zeroHp.pending=true;entry.zeroHp.gmOutcome='pending-creature';}
    }
    else entry.zeroHp=combatZeroHpState(entry.zeroHp,source,stamp);
    return entry;
  }

  function resolveDeathSaveState(previous, roll, round, stamp) {
    var state=combatZeroHpState(previous,'',stamp),coin=Math.max(1,Math.min(2,Math.floor(Number(roll)||1))),success=coin===2;
    state.successes=Math.min(4,state.successes+(success?1:0));
    state.failures=Math.min(4,state.failures+(success?0:1));
    state.lastRoll=coin;state.lastCoin=success?'life':'death';
    state.lastRollRound=Math.max(1,Math.floor(Number(round)||1));
    state.lastOutcome=success?'success':'failure';
    state.updatedAt=Math.max(0,Number(stamp)||now());
    state.forcedNextCoin='';
    if(state.successes>=4){state.successes=4;state.pending=false;state.state='stabilized';state.unconsciousHours=rollDie(8);state.gmOutcome='stabilized';}
    else if(state.failures>=4){state.failures=4;state.pending=false;state.state='awaiting-gm';state.gmOutcome='pending';}
    else{state.pending=true;state.state='death-saves';}
    return state;
  }

  function normalizePreparedReactionInput(input, fallbackText) {
    var source=input&&typeof input==='object'?input:{text:input},triggerKinds=['manual','enemy-in-range','attacked','ally-damaged','turn-start','custom'],actionKinds=['ranged-attack','melee-attack','use-item','move','ability','custom'];
    function short(value,length){return String(value||'').trim().slice(0,length);}
    var triggerKind=short(source.triggerKind,40),actionKind=short(source.actionKind,40);
    if(triggerKinds.indexOf(triggerKind)<0)triggerKind='manual';
    if(actionKinds.indexOf(actionKind)<0)actionKind='custom';
    var triggerLabels={manual:'По сигналу мастера','enemy-in-range':'Враг входит в дальность',attacked:'Персонажа атакуют','ally-damaged':'Союзник получает урон','turn-start':'Начинается выбранный ход',custom:'Особое условие'};
    var actionLabels={'ranged-attack':'Дальняя атака','melee-attack':'Ближняя атака','use-item':'Применить предмет',move:'Перемещение',ability:'Способность',custom:'Особое действие'};
    var triggerText=short(source.triggerText,120)||triggerLabels[triggerKind],actionText=short(source.actionText,120)||actionLabels[actionKind],detail=short(source.detail,180),text=short(source.text||fallbackText,220);
    if(!text)text=short('Когда '+triggerText.toLowerCase()+' — '+actionText.toLowerCase()+(source.targetName?' по цели «'+short(source.targetName,80)+'»':'')+(source.itemName?' предметом «'+short(source.itemName,80)+'»':'')+(detail?'. '+detail:''),220);
    return{version:2,text:text,triggerKind:triggerKind,triggerText:triggerText,actionKind:actionKind,actionText:actionText,targetKey:short(source.targetKey,160),targetName:short(source.targetName,120),weaponId:short(source.weaponId,160),weaponName:short(source.weaponName,120),itemId:short(source.itemId,160),itemName:short(source.itemName,120),detail:detail};
  }

  function combatStat(entry, key) {
    var stat = entry && entry.stats && entry.stats[key] || {};
    var base=typeof stat === 'number'?combatNumber(stat,0):combatNumber(stat.cur != null && stat.cur !== 0 ? stat.cur : stat.base, 0),learningMod=(Array.isArray(entry&&entry.spellLearningEffects)?entry.spellLearningEffects:[]).reduce(function(sum,effect){return sum+(effect&&String(effect.stat||'')===String(key||'')?combatNumber(effect.amount,0):0);},0);
    return base+learningMod;
  }

  function combatLearningAttackPenalty(entry) {
    return (Array.isArray(entry&&entry.spellLearningEffects)?entry.spellLearningEffects:[]).reduce(function(sum,effect){return sum+(effect&&String(effect.kind||'')==='attack-penalty'&&String(effect.until||'')==='next-attack'?combatNumber(effect.amount,0):0);},0);
  }

  function combatLearningRangePenalty(entry, combat) {
    var battleStartedAt=Math.max(0,Number(combat&&combat.battleStartedAt||combat&&combat.startedAt)||0);
    return (Array.isArray(entry&&entry.spellLearningEffects)?entry.spellLearningEffects:[]).reduce(function(sum,effect){
      if(!effect||String(effect.kind||'')!=='range-penalty'||String(effect.until||'')!=='next-battle')return sum;
      if(battleStartedAt&&Math.max(0,Number(effect.createdAt)||0)>=battleStartedAt)return sum;
      return sum+combatNumber(effect.amount,0);
    },0);
  }

  function combatConsumeLearningAttackPenalty(entry) {
    entry=entry&&typeof entry==='object'?entry:{};
    var before=Array.isArray(entry.spellLearningEffects)?entry.spellLearningEffects:[],consumed=before.filter(function(effect){return effect&&String(effect.kind||'')==='attack-penalty'&&String(effect.until||'')==='next-attack';});
    if(consumed.length)entry.spellLearningEffects=before.filter(function(effect){return !effect||String(effect.kind||'')!=='attack-penalty'||String(effect.until||'')!=='next-attack';});
    return consumed;
  }

  function combatUnarmedProfile() {
    return { id:'unarmed', name:'Безоружный удар', damageFormula:'1d4', damageType:'Дробящий', range:'1 клетка', stat:'str', slot:'natural', handsRequired:0 };
  }

  function combatWeaponProfiles(entry) {
    var profiles=entry&&Array.isArray(entry.weaponProfiles)?entry.weaponProfiles.filter(Boolean).slice(0,11):[];
    if(!profiles.some(function(profile){return String(profile&&profile.id||'')==='unarmed';}))profiles.unshift(combatUnarmedProfile());
    return profiles.slice(0,12);
  }

  function combatWeaponIsRanged(profile) {
    profile=profile&&typeof profile==='object'?profile:{};
    var identity=[profile.id,profile.name,profile.nameUk,profile.type,profile.category,profile.family].concat(profile.tags||[]).join(' ').toLowerCase();
    return combatRangeCells(profile.range||profile.rangeCells||'1 клетка')>1||/(?:^|[^a-zа-яіїєґ])(ranged|projectile|bow|longbow|shortbow|crossbow|sling|firearm|gun|лук|луки|лука|цибуля|арбалет|праща|стрелков|дальнобой)(?:[^a-zа-яіїєґ]|$)/i.test(identity);
  }

  var RETALIATION_SPIKE_ID='1773672381766',RETALIATION_SPIKE_KEY='spell-'+RETALIATION_SPIKE_ID,RETALIATION_SPIKE_AUTOMATION='retaliation-spike-v1';

  function combatMainWeapon(entry) {
    var profiles=combatWeaponProfiles(entry),armed=profiles.filter(function(profile){return profile&&String(profile.id||'')!=='unarmed';});
    return armed.find(function(profile){return String(profile.slot||'')==='mainHand';})||armed[0]||profiles[0]||combatUnarmedProfile();
  }

  function characterHasPreparedSpell(character, spellId) {
    character=character&&typeof character==='object'?character:{};spellId=String(spellId||'');
    var refs=Array.isArray(character.spellRefs)?character.spellRefs:[],prepared=character.preparedSpells&&typeof character.preparedSpells==='object'?character.preparedSpells:{};
    return refs.some(function(id){return String(id)===spellId;})&&character.spellsLearned&&character.spellsLearned[spellId]===true&&['kodex','folio','obrad'].some(function(type){return Array.isArray(prepared[type])&&prepared[type].some(function(id){return String(id)===spellId;});});
  }

  function combatScopedAbilityUsed(character, resourceKey, combat) {
    var state=character&&character.abilityUsage&&character.abilityUsage[resourceKey];
    if(!state||typeof state!=='object')return 0;
    var battleScope=combatBattleScopeKey(combat);if(battleScope&&String(state.scopeKind||'')==='battle'&&String(state.scopeKey||'')!==battleScope)return 0;
    return Math.max(0,Number(state.used)||0);
  }

  function createRetaliationSpikeRequest(room, combat, attacker, target, damage, sourceEventId, stamp) {
    if(!room||!combat||!target||!target.uid||!attacker||String(attacker.key||'')===String(target.key||'')||Math.max(0,Number(damage)||0)<=0||Math.max(0,Number(target.hp)||0)<=0||Math.max(0,Number(attacker.hp==null?attacker.hpMax:attacker.hp)||0)<=0)return null;
    var member=room.members&&room.members[target.uid],character=member&&member.character,profile=automatedSpellProfileById(RETALIATION_SPIKE_ID);
    if(!member||member.role!=='player'||!character||!profile||profile.automationKey!==RETALIATION_SPIKE_AUTOMATION||!characterHasPreparedSpell(character,RETALIATION_SPIKE_ID))return null;
    if(member.reactionRequest&&member.reactionRequest.id)return null;
    var economy=Object.assign({reaction:1},target.economy||{}),restrictions=combatRestrictions(target),maxUses=Math.max(1,Number(profile.maxUses)||2);
    if(restrictions.blocked.reaction||Number(economy.reaction||0)<1||combatScopedAbilityUsed(character,RETALIATION_SPIKE_KEY,combat)>=maxUses)return null;
    var weapon=combatMainWeapon(target),rangeCells=Math.max(0,combatRangeCells(weapon.range||'1 клетка')+(combatWeaponIsRanged(weapon)?combatLearningRangePenalty(target,combat):0)),distance=combatEntryDistance(room,target,attacker);
    if(distance!=null&&distance>rangeCells)return null;
    var actionKind=rangeCells>1?'ranged-attack':'melee-attack',requestId='retaliation-spike-'+String(sourceEventId||stamp).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,140);
    return{id:requestId,status:'pending',stage:'player-choice',sourceKind:'automated-ability-reaction',automationKey:RETALIATION_SPIKE_AUTOMATION,sourceId:RETALIATION_SPIKE_ID,resourceKey:RETALIATION_SPIKE_KEY,resourceMax:maxUses,resourceScopeKind:'battle',sourceEventId:String(sourceEventId||''),participantKey:String(target.key||''),participantUid:String(target.uid||''),participantName:String(target.name||member.name||'Игрок'),actionKind:actionKind,actionText:'Ответный Шип',actionTextUk:'Шип відплати',detail:'Вы получили урон. Потратьте реакцию, чтобы немедленно атаковать основным оружием; основное действие следующего хода будет потеряно.',detailUk:'Ви отримали шкоду. Витратьте реакцію, щоб негайно атакувати основною зброєю; основну дію наступного ходу буде втрачено.',targetKey:String(attacker.key||''),targetName:String(attacker.name||'Атакующий'),targetNameUk:String(attacker.nameUk||attacker.name||'Атакувальник'),weaponId:String(weapon.id||''),weaponName:String(weapon.name||'Основное оружие'),nextTurnLongActionDebt:1,requestedBy:'combat-resolver',createdAt:stamp};
  }

  function normalizeCombatFormula(formula) {
    var source=String(formula||'').toLowerCase().replace(/[дd]/g,'d').replace(/[−–—]/g,'-').replace(/\s+/g,'');
    var match=source.match(/(\d{1,2})d(\d{1,3})([+-]\d+)?/i);
    return match ? match[1]+'d'+match[2]+(match[3]||'') : '1d4';
  }

  function combatDamageStatBonus(entry, profile, statKey) {
    profile=profile&&typeof profile==='object'?profile:{};
    var normalized=normalizeCombatFormula(profile.damageFormula||'1d4'),hasExplicitFlat=/[+-]\d+$/.test(normalized);
    if(profile.damageIncludesStat===true||profile.addStatToDamage===false||hasExplicitFlat&&profile.addStatToDamage!==true)return 0;
    return combatStat(entry,statKey||profile.stat||'str');
  }

  function rollFormula(formula, critical) {
    var normalized=normalizeCombatFormula(formula),match=normalized.match(/^(\d{1,2})d(\d{1,3})([+-]\d+)?$/i);
    var count = match ? Math.max(1, Math.min(20, Number(match[1]) || 1)) : 1;
    var sides = match ? Math.max(2, Math.min(100, Number(match[2]) || 4)) : 4;
    var bonus = match ? Number(match[3] || 0) : 0, rolls = [], total = bonus;
    for (var i = 0; i < count * (critical ? 2 : 1); i += 1) { var value = rollDie(sides); rolls.push(value); total += value; }
    return { total:total, rolls:rolls, formula:count+'d'+sides+(bonus?(bonus>0?'+':'')+bonus:'') };
  }

  function rollFormulaWithMode(formula, critical, mode) {
    var first=rollFormula(formula,critical),normalized=['advantage','disadvantage'].indexOf(String(mode||''))>=0?String(mode):'normal';
    if(normalized==='normal')return Object.assign({},first,{rollMode:'normal',alternatives:[{rolls:(first.rolls||[]).slice(),total:Number(first.total)||0,kept:true}]});
    var second=rollFormula(formula,critical),firstTotal=Number(first.total)||0,secondTotal=Number(second.total)||0,keepFirst=normalized==='advantage'?firstTotal>=secondTotal:firstTotal<=secondTotal,kept=keepFirst?first:second,discarded=keepFirst?second:first;
    return Object.assign({},kept,{rollMode:normalized,discardedRolls:(discarded.rolls||[]).slice(),discardedTotal:Number(discarded.total)||0,alternatives:[
      {rolls:(first.rolls||[]).slice(),total:firstTotal,kept:keepFirst},
      {rolls:(second.rolls||[]).slice(),total:secondTotal,kept:!keepFirst}
    ]});
  }

  function statusTurnTick(entry) {
    var effects = combatStatusEffects(entry), keys = combatStatusKeys(entry), seen = {}, changes = [], impacts = [], saves = [], removedKeys = {};
    effects.forEach(function (effect) {
      var effectKey=normalizeCombatStatusKey(effect);if(effectKey&&keys.indexOf(effectKey)<0)keys.push(effectKey);
    });
    var hpMax = combatEffectiveHpMax(entry);
    var hp = Math.min(hpMax, Math.max(0, combatNumber(entry && entry.hp != null ? entry.hp : hpMax, 0)));
    var tempHp = Math.max(0, combatNumber(entry && entry.tempHp, 0));
    keys.forEach(function (key) {
      if (seen[key]) return;
      seen[key] = true;
      var keyEffects=effects.filter(function(item){return normalizeCombatStatusKey(item)===key;}),effect=keyEffects[0];
      var delta = 0;
      if(key==='burn'){
        delta=-rollDie(4);
      }else if(key==='poison'){
        delta=-1;
      }else if(key==='bleed'){
        var bleedStacks=keyEffects.length
          ? keyEffects.reduce(function(total,item){return Math.min(20,total+Math.max(1,Math.min(20,Math.floor(Number(item.stacks)||1))));},0)
          : Math.max(1,combatStatusLevel(entry,key));
        delta=-Math.max(1,Math.min(20,bleedStacks));
      }else if (effect && (effect.tickType === 'damage' || effect.tickType === 'heal')) {
        var tickTotal=0,tickStacks=Math.max(1,Math.min(20,Math.floor(Number(effect.stacks)||1)));
        for(var stackIndex=0;stackIndex<tickStacks;stackIndex+=1)tickTotal+=Number(effect.tickValue)>0?Number(effect.tickValue):rollFormula(effect.tickDice || '1d4', false).total;
        delta = effect.tickType === 'heal' ? tickTotal : -tickTotal;
      } else if (effect && effect.tickType === 'hp' && Number(effect.tickValue)) {
        delta = Number(effect.tickValue);
      }
      if (!delta && key === 'regen') delta = rollDie(4);
      if (!delta) return;
      var requestedDelta=delta,before=hp,beforeTempHp=tempHp,vitalsResult=applyVitalsDomainOperation({hp:hp,hpMax:hpMax,tempHp:tempHp},delta<0?{damage:Math.abs(delta)}:{heal:delta}),absorbed=vitalsResult.absorbed;
      hp=vitalsResult.hp;tempHp=vitalsResult.tempHp;delta=hp-before;
      var labels = { burn:'Горит', poison:'Отравлен', bleed:'Кровотечение', regen:'Регенерация' };
      changes.push((labels[key] || effect && effect.value || key) + ': ' + (delta > 0 ? '+' : '') + delta + ' HP' + (absorbed ? ' (🛡 поглощено ' + absorbed + ')' : ''));
      if (before === hp && !absorbed) changes.pop();
      else impacts.push({statusKey:key,label:labels[key]||effect&&effect.label||effect&&effect.value||key,type:requestedDelta<0?'damage':'heal',amount:Math.abs(requestedDelta),hpDelta:hp-before,tempHpAbsorbed:absorbed,beforeHp:before,beforeTempHp:beforeTempHp,hp:hp,tempHp:tempHp,damageType:String(effect&&effect.damageType||(key==='burn'?'fire':''))});
    });
    var modifiers=combatStatusModifiers(Object.assign({},entry,{statuses:keys,statusEffects:effects}));
    var statLabels={str:'Сила',dex:'Ловкость',int:'Интеллект',cha:'Харизма',per:'Восприятие',con:'Выносливость'};
    keys.forEach(function(key){
      var effect=effects.filter(function(item){return item&&normalizeCombatStatusKey(item)===key;})[0],rule=Object.assign({},modifiers.byKey[key]||{},effect||{});
      if(key==='poison')Object.assign(rule,{autoRemove:'save_dc',saveDC:14,saveStat:'con'});
      if(rule.autoRemove!=='save_dc'||Number(rule.saveDC)<=0)return;
      var stat=['str','dex','int','cha','per','con'].indexOf(rule.saveStat)>=0?rule.saveStat:'con';
      var mode=combatRollMode('normal',false,modifiers.hasDisadvantage||modifiers.saveDisadvantage||(stat==='dex'&&modifiers.dexSaveDisadvantage)||combatStatusLevel(entry,'exhausted')>=3),first=rollDie(20),second=mode==='normal'?null:rollDie(20);
      var natural=second==null?first:(mode==='advantage'?Math.max(first,second):Math.min(first,second)),bonus=combatStat(entry,stat),total=natural+bonus,success=natural===20||(natural!==1&&total>=Number(rule.saveDC));
      saves.push({statusKey:key,label:rule.label||rule.value||key,statKey:stat,roll:natural,rolls:second==null?[first]:[first,second],mode:mode,bonus:bonus,total:total,dc:Number(rule.saveDC),success:success});
      changes.push((rule.label||rule.value||key)+': спасбросок '+statLabels[stat]+' '+total+' против DC '+Number(rule.saveDC)+' — '+(success?'успех, состояние снято':'провал'));
      if(success)removedKeys[key]=true;
    });
    if(Object.keys(removedKeys).length){
      keys=keys.filter(function(key){return !removedKeys[key];});
      effects=effects.filter(function(effect){return !effect||!removedKeys[normalizeCombatStatusKey(effect)];});
    }
    return { hp:hp, hpMax:hpMax, tempHp:tempHp, statuses:keys, statusEffects:effects, changes:changes, impacts:impacts, saves:saves, removedStatuses:Object.keys(removedKeys) };
  }

  function expireTurnStatuses(entry) {
    var effects = combatStatusEffects(entry), expired = [], active = [];
    effects.forEach(function (effect) {
      if (effect.autoRemove === 'end_of_turn') { expired.push(effect); return; }
      var unit=normalizeStatusDurationUnit(effect.durationUnit||effect.unit,'manual');
      if (unit === 'rounds') {
        effect.remaining = Math.max(0, Number(effect.remainingRounds!=null?effect.remainingRounds:effect.remaining) - 1);
        effect.remainingRounds=effect.remaining;
        effect.unit='rounds';
        effect.durationUnit='rounds';
        if (!effect.remaining) { expired.push(effect); return; }
      }
      active.push(effect);
    });
    var statuses = combatStatusKeys(entry).filter(function (key) {
      return !expired.some(function (effect) { return normalizeCombatStatusKey(effect) === key; }) || active.some(function (effect) { return normalizeCombatStatusKey(effect) === key; });
    });
    var hpMax=Math.max(0,combatNumber(entry&&entry.hpMax,0)),statusBaseHpMax=Math.max(0,combatNumber(entry&&entry.statusBaseHpMax,0));
    if(statuses.indexOf('exhausted')<0&&statusBaseHpMax){hpMax=statusBaseHpMax;statusBaseHpMax=0;}
    return { effects:active, statuses:statuses, expired:expired, hpMax:hpMax, statusBaseHpMax:statusBaseHpMax||null };
  }

  function normalizeWorldClock(clock) {
    clock=clock&&typeof clock==='object'?clock:{};
    var totalMinutes=Math.max(0,Math.min(525600000,Math.floor(Number(clock.totalMinutes)||0)));
    return{
      calendarId:String(clock.calendarId||'zargota-lvk').slice(0,40),
      displayMode:clock.displayMode==='exact'?'exact':'phase',
      widgetMode:['always','brief','hidden'].indexOf(clock.widgetMode)>=0?clock.widgetMode:'always',
      totalMinutes:totalMinutes,
      day:Math.floor(totalMinutes/1440)+1,
      minuteOfDay:totalMinutes%1440,
      revision:Math.max(0,Math.floor(Number(clock.revision)||0)),
      updatedAt:Math.max(0,Number(clock.updatedAt)||0),
      updatedBy:String(clock.updatedBy||'').slice(0,128),
      appliedOperationIds:clock.appliedOperationIds&&typeof clock.appliedOperationIds==='object'?clock.appliedOperationIds:{},
      lastOperation:clock.lastOperation&&typeof clock.lastOperation==='object'?clock.lastOperation:null
    };
  }

  function advanceWorldTimedStatusEffects(source, deltaMinutes) {
    source=source&&typeof source==='object'?source:{};
    deltaMinutes=Math.max(0,Math.floor(Number(deltaMinutes)||0));
    var effects=Array.isArray(source.statusEffects)?source.statusEffects:[],expiredKeys={},changed=false;
    var nextEffects=effects.reduce(function(result,effect){
      if(!effect||typeof effect!=='object'){result.push(effect);return result;}
      var unit=normalizeStatusDurationUnit(effect.durationUnit||effect.unit,'manual');
      var factor=unit==='days'?1440:(unit==='hours'?60:(unit==='minutes'?1:0));
      if(!factor||!deltaMinutes){result.push(effect);return result;}
      var remainingUnits=Math.max(0,Number(effect.remaining==null?effect.duration:effect.remaining)||0);
      var beforeMinutes=Math.max(0,Math.floor(Number(effect.remainingMinutes==null?remainingUnits*factor:effect.remainingMinutes)||0));
      var afterMinutes=Math.max(0,beforeMinutes-deltaMinutes),key=normalizeCombatStatusKey(effect);
      if(afterMinutes<=0){changed=true;if(key)expiredKeys[key]=true;return result;}
      if(afterMinutes!==beforeMinutes){
        var next=Object.assign({},effect);
        next.unit=unit;next.durationUnit=unit;next.remainingMinutes=afterMinutes;
        next.durationMinutes=Math.max(afterMinutes,Math.floor(Number(effect.durationMinutes)||Math.max(1,Number(effect.duration)||1)*factor));
        next.remaining=Math.ceil(afterMinutes/factor);
        next.remainingRounds=null;
        result.push(next);changed=true;return result;
      }
      result.push(effect);return result;
    },[]);
    var statuses=Array.isArray(source.statuses)?source.statuses:[],nextStatuses=statuses;
    if(Object.keys(expiredKeys).length){
      var surviving={};
      nextEffects.forEach(function(effect){var key=normalizeCombatStatusKey(effect);if(key)surviving[key]=true;});
      nextStatuses=statuses.filter(function(status){
        var key=normalizeCombatStatusKey(status);
        return !expiredKeys[key]||surviving[key];
      });
      if(nextStatuses.length!==statuses.length)changed=true;
    }
    if(!changed)return{value:source,changed:false,expiredKeys:[]};
    return{
      value:Object.assign({},source,{statusEffects:nextEffects,statuses:nextStatuses}),
      changed:true,
      expiredKeys:Object.keys(expiredKeys)
    };
  }

  function advanceRoomWorldTimeState(room, deltaMinutes, operationId, uid, timestamp) {
    if(!room||typeof room!=='object')return{room:room,changed:false,duplicate:false,expiredCount:0};
    deltaMinutes=Math.floor(Number(deltaMinutes)||0);
    operationId=String(operationId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
    timestamp=Math.max(1,Number(timestamp)||now());
    var clock=normalizeWorldClock(room.worldClock);
    if(operationId&&clock.appliedOperationIds[operationId])return{room:room,changed:false,duplicate:true,expiredCount:0,beforeMinutes:clock.totalMinutes,afterMinutes:clock.totalMinutes};
    var next=Object.assign({},room),expiredCount=0,projectionChanged=false;
    function advanceContainer(source){
      var result=advanceWorldTimedStatusEffects(source,deltaMinutes);
      if(result.changed){projectionChanged=true;expiredCount+=result.expiredKeys.length;}
      return result.value;
    }
    var members=room.members&&typeof room.members==='object'?Object.assign({},room.members):{};
    Object.keys(members).forEach(function(memberUid){
      var member=members[memberUid];if(!member||!member.character)return;
      var character=advanceContainer(member.character);if(character===member.character)return;
      character=Object.assign({},character,{
        revision:Math.max(0,Number(character.revision)||0)+1,
        updatedAt:timestamp,updatedBy:uid,source:'gm-world-time',syncOperationId:operationId
      });
      members[memberUid]=Object.assign({},member,{character:character});
    });
    next.members=members;
    if(room.scene&&Array.isArray(room.scene.tokens)){
      var sceneChanged=false,sceneTokens=room.scene.tokens.map(function(token){var advanced=advanceContainer(token);if(advanced!==token)sceneChanged=true;return advanced;});
      if(sceneChanged)next.scene=Object.assign({},room.scene,{tokens:sceneTokens});
    }
    if(room.zones&&typeof room.zones==='object'){
      var zones=Object.assign({},room.zones),zonesChanged=false;
      Object.keys(zones).forEach(function(zoneId){
        var zone=zones[zoneId];if(!zone||!Array.isArray(zone.tokens))return;
        var zoneChanged=false,tokens=zone.tokens.map(function(token){var advanced=advanceContainer(token);if(advanced!==token)zoneChanged=true;return advanced;});
        if(zoneChanged){zones[zoneId]=Object.assign({},zone,{tokens:tokens});zonesChanged=true;}
      });
      if(zonesChanged)next.zones=zones;
    }
    if(room.combat&&Array.isArray(room.combat.order)){
      var combatChanged=false,order=room.combat.order.map(function(entry){var advanced=advanceContainer(entry);if(advanced!==entry)combatChanged=true;return advanced;});
      if(combatChanged)next.combat=Object.assign({},room.combat,{order:order,updatedAt:timestamp});
    }
    var beforeMinutes=clock.totalMinutes,afterMinutes=Math.min(525600000,beforeMinutes+deltaMinutes);
    next.worldClock=Object.assign({},clock,{
      totalMinutes:afterMinutes,
      day:Math.floor(afterMinutes/1440)+1,
      minuteOfDay:afterMinutes%1440,
      revision:clock.revision+1,
      updatedAt:timestamp,
      updatedBy:String(uid||'').slice(0,128),
      appliedOperationIds:rememberActionOperation(clock.appliedOperationIds,operationId,timestamp),
      lastOperation:{operationId:operationId,beforeMinutes:beforeMinutes,afterMinutes:afterMinutes,deltaMinutes:deltaMinutes,uid:String(uid||'').slice(0,128),ts:timestamp,expiredCount:expiredCount}
    });
    next.updatedAt=timestamp;
    return{room:next,changed:true,duplicate:false,expiredCount:expiredCount,beforeMinutes:beforeMinutes,afterMinutes:afterMinutes,projectionChanged:projectionChanged};
  }

  function setRoomWorldClockState(room, targetTotalMinutes, displayMode, operationId, uid, timestamp) {
    if(!room||typeof room!=='object')return{room:room,changed:false,duplicate:false,expiredCount:0};
    targetTotalMinutes=Math.max(0,Math.min(525600000,Math.floor(Number(targetTotalMinutes)||0)));
    displayMode=displayMode==='exact'?'exact':'phase';operationId=String(operationId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);timestamp=Math.max(1,Number(timestamp)||now());
    var clock=normalizeWorldClock(room.worldClock);
    if(operationId&&clock.appliedOperationIds[operationId])return{room:room,changed:false,duplicate:true,expiredCount:0,beforeMinutes:clock.totalMinutes,afterMinutes:clock.totalMinutes};
    var beforeMinutes=clock.totalMinutes,forwardDelta=Math.max(0,targetTotalMinutes-beforeMinutes),result;
    if(forwardDelta){
      result=advanceRoomWorldTimeState(room,forwardDelta,operationId,uid,timestamp);
      var advancedClock=normalizeWorldClock(result.room&&result.room.worldClock);
      result.room.worldClock=Object.assign({},advancedClock,{calendarId:'zargota-lvk',displayMode:displayMode,totalMinutes:targetTotalMinutes,day:Math.floor(targetTotalMinutes/1440)+1,minuteOfDay:targetTotalMinutes%1440,lastOperation:Object.assign({},advancedClock.lastOperation,{kind:'set',displayMode:displayMode})});
      result.afterMinutes=targetTotalMinutes;return result;
    }
    var next=Object.assign({},room);
    next.worldClock=Object.assign({},clock,{
      calendarId:'zargota-lvk',displayMode:displayMode,totalMinutes:targetTotalMinutes,
      day:Math.floor(targetTotalMinutes/1440)+1,minuteOfDay:targetTotalMinutes%1440,
      revision:clock.revision+1,updatedAt:timestamp,updatedBy:String(uid||'').slice(0,128),
      appliedOperationIds:rememberActionOperation(clock.appliedOperationIds,operationId,timestamp),
      lastOperation:{kind:'set',operationId:operationId,beforeMinutes:beforeMinutes,afterMinutes:targetTotalMinutes,deltaMinutes:targetTotalMinutes-beforeMinutes,displayMode:displayMode,uid:String(uid||'').slice(0,128),ts:timestamp,expiredCount:0}
    });
    next.updatedAt=timestamp;
    return{room:next,changed:true,duplicate:false,expiredCount:0,beforeMinutes:beforeMinutes,afterMinutes:targetTotalMinutes,projectionChanged:false};
  }

  function normalizeRoomCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function normalizePlayerCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }

  function sessionTabId() {
    try {
      var existing = String(sessionStorage.getItem(TAB_ID_KEY) || '');
      if (/^tab-[a-zA-Z0-9_-]{8,120}$/.test(existing)) return existing;
      var suffix = '';
      if (w.crypto && typeof w.crypto.randomUUID === 'function') suffix = w.crypto.randomUUID().replace(/-/g, '');
      else if (w.crypto && typeof w.crypto.getRandomValues === 'function') {
        var bytes = new Uint32Array(3);
        w.crypto.getRandomValues(bytes);
        suffix = Array.prototype.map.call(bytes, function (value) { return value.toString(36); }).join('');
      }
      if (!suffix) suffix = Date.now().toString(36) + Math.random().toString(36).slice(2);
      var created = 'tab-' + suffix.slice(0, 120);
      sessionStorage.setItem(TAB_ID_KEY, created);
      return created;
    } catch (error) {
      return 'tab-memory-' + Math.random().toString(36).slice(2, 14);
    }
  }

  function persistCombatOutcomeBeforeEnd(room, stamp, updatedBy) {
    room=room&&typeof room==='object'?room:{};
    var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order:[],battleStartedAt=Math.max(0,Number(combat&&combat.battleStartedAt||combat&&combat.startedAt)||0);
    function copyEntryToToken(token,entry){
      if(!token||!entry)return;
      token.hp=Math.max(0,combatNumber(entry.hp,0));
      token.tempHp=Math.max(0,combatNumber(entry.tempHp,0));
      token.statuses=Array.isArray(entry.statuses)?entry.statuses.slice():[];
      token.statusEffects=Array.isArray(entry.statusEffects)?entry.statusEffects.slice():[];
      token.zeroHp=entry.zeroHp&&typeof entry.zeroHp==='object'?Object.assign({},entry.zeroHp):null;
      if(Array.isArray(entry.injuries))token.injuries=entry.injuries.slice(0,4);
      if(entry.hpMax!=null)token.hpMax=Math.max(0,combatNumber(entry.hpMax,0));
      if(entry.baseHpMax!=null)token.baseHpMax=Math.max(0,combatNumber(entry.baseHpMax,0));
    }
    order.forEach(function(entry){
      if(!entry)return;
      if(Array.isArray(entry.spellLearningEffects))entry.spellLearningEffects=entry.spellLearningEffects.filter(function(effect){return !effect||String(effect.kind||'')!=='range-penalty'||String(effect.until||'')!=='next-battle'||battleStartedAt&&Math.max(0,Number(effect.createdAt)||0)>=battleStartedAt;});
      if(entry.tokenId){
        (room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token){if(token&&String(token.id)===String(entry.tokenId))copyEntryToToken(token,entry);});
        Object.keys(room.zones||{}).forEach(function(zoneId){(room.zones[zoneId]&&Array.isArray(room.zones[zoneId].tokens)?room.zones[zoneId].tokens:[]).forEach(function(token){if(token&&String(token.id)===String(entry.tokenId))copyEntryToToken(token,entry);});});
      }
      var member=entry.uid&&room.members&&room.members[entry.uid],character=member&&member.character;
      if(!character)return;
      character.hpCur=Math.max(0,combatNumber(entry.hp,0));
      character.tempHp=Math.max(0,combatNumber(entry.tempHp,0));
      character.statuses=Array.isArray(entry.statuses)?entry.statuses.slice():[];
      character.statusEffects=Array.isArray(entry.statusEffects)?entry.statusEffects.slice():[];
      character.spellLearningEffects=Array.isArray(entry.spellLearningEffects)?entry.spellLearningEffects.slice(0,20):[];
      character.deathSaves=entry.zeroHp&&typeof entry.zeroHp==='object'?Object.assign({},entry.zeroHp):null;
      if(Array.isArray(entry.injuries))character.injuries=entry.injuries.slice(0,4);
      if(entry.hpMax!=null)character.hpMax=Math.max(0,combatNumber(entry.hpMax,0));
      if(entry.baseHpMax!=null)character.baseHpMax=Math.max(0,combatNumber(entry.baseHpMax,0));
      character.revision=Math.max(0,Number(character.revision)||0)+1;
      character.updatedAt=stamp;character.updatedBy=updatedBy;character.source='combat-end';
    });
    return room;
  }

  function sessionTabStartedAt() {
    try {
      var existing = Math.max(0, Number(sessionStorage.getItem(TAB_STARTED_KEY)) || 0);
      if (existing) return existing;
      var created = now();
      sessionStorage.setItem(TAB_STARTED_KEY, String(created));
      return created;
    } catch (error) {
      return now();
    }
  }

  function tabCoordinationMessage(type, session) {
    if (!tabChannel) return;
    session = session || readSession();
    if (!session || !session.code) return;
    try {
      tabChannel.postMessage({
        type:type || 'heartbeat',
        tabId:sessionTabId(),
        startedAt:sessionTabStartedAt(),
        roomCode:String(session.code || ''),
        uid:String(session.uid || ''),
        role:String(session.role || ''),
        claimedAt:Math.max(0, Number(session.tabClaimedAt) || 0),
        time:now()
      });
    } catch (error) {}
  }

  function pruneTabPeers() {
    // Background tabs may throttle timers to roughly one callback per minute.
    // A longer lease avoids accidental dual ownership; explicit release and
    // takeover remain immediate.
    var cutoff = now() - 120000, changed = false;
    Object.keys(tabPeers).forEach(function (tabId) {
      if (!tabPeers[tabId] || Number(tabPeers[tabId].time) < cutoff) {
        delete tabPeers[tabId];
        changed = true;
      }
    });
    return changed;
  }

  function tabCoordinationState() {
    pruneTabPeers();
    var session = readSession(), ownId = sessionTabId(), roomCode = String(session && session.code || ''), uid = String(session && session.uid || '');
    var roomPeers = Object.keys(tabPeers).map(function (tabId) { return tabPeers[tabId]; }).filter(function (peer) {
      return roomCode && peer && String(peer.roomCode || '') === roomCode && String(peer.tabId || '') !== ownId;
    });
    var peers = roomPeers.filter(function (peer) {
      return uid && String(peer.uid || '') === uid;
    });
    var candidates = session && uid ? peers.concat([{
      tabId:ownId,
      startedAt:sessionTabStartedAt(),
      claimedAt:Math.max(0, Number(session.tabClaimedAt) || 0)
    }]) : [];
    candidates.sort(function (a, b) {
      var claimDifference = Number(b.claimedAt || 0) - Number(a.claimedAt || 0);
      if (claimDifference) return claimDifference;
      return Number(a.startedAt || 0) - Number(b.startedAt || 0) || String(a.tabId || '').localeCompare(String(b.tabId || ''));
    });
    var owner = candidates[0] || null;
    return {
      available:!!tabChannel,
      tabId:ownId,
      roomCode:roomCode,
      active:session ? peers.length + 1 : 0,
      roomActive:session ? roomPeers.length + 1 : 0,
      isSecondary:!!(session && owner && String(owner.tabId || '') !== ownId),
      ownerTabId:String(owner && owner.tabId || ''),
      canTakeover:!!(session && uid && owner && String(owner.tabId || '') !== ownId)
    };
  }

  function tabCanWrite() {
    var session = readSession();
    return !session || !tabCoordinationState().isSecondary;
  }

  function resumePrimaryTab(session) {
    session = session || readSession();
    if (!connected || !session || !tabCanWrite()) return Promise.resolve();
    return Promise.all([
      Promise.resolve(setPresence(session)),
      Promise.resolve(flushCharacterOutbox()),
      Promise.resolve(flushGameplayOutbox())
    ]).catch(function () {});
  }

  function notifyTabCoordination() {
    var resumePromise = Promise.resolve();
    if (typeof api !== 'undefined' && api && api.getSnapshot) {
      var state = tabCoordinationState(), wasSecondary = tabWasSecondary;
      tabWasSecondary = !!state.isSecondary;
      if (tabWasSecondary) clearPresenceDisconnectHandles();
      else if (wasSecondary && connected) resumePromise = resumePrimaryTab(readSession());
      emit();
    }
    return resumePromise;
  }

  function initTabCoordination() {
    if (!w || typeof w.BroadcastChannel !== 'function' || tabChannel) return;
    try {
      tabChannel = new w.BroadcastChannel(TAB_CHANNEL_NAME);
      tabChannel.onmessage = function (event) {
        var data = event && event.data || {}, ownId = sessionTabId();
        if (!data.tabId || String(data.tabId) === ownId) return;
        if (data.type === 'release') {
          if (tabPeers[data.tabId]) {
            var releasedPeer=tabPeers[data.tabId], session=readSession();
            var reassertPresence=typeof api!=='undefined'&&api&&connected&&!tabWasSecondary&&session&&
              String(releasedPeer.roomCode||'')===String(session.code||'')&&String(releasedPeer.uid||'')===String(session.uid||'');
            delete tabPeers[data.tabId];
            notifyTabCoordination();
            if(reassertPresence&&tabCanWrite())setPresence(session);
          }
          return;
        }
        if (data.type !== 'heartbeat' && data.type !== 'probe' && data.type !== 'takeover') return;
        tabPeers[data.tabId] = {
          tabId:String(data.tabId),
          startedAt:Math.max(0, Number(data.startedAt) || 0),
          roomCode:String(data.roomCode || ''),
          uid:String(data.uid || ''),
          role:String(data.role || ''),
          claimedAt:Math.max(0, Number(data.claimedAt) || 0),
          time:now()
        };
        if (data.type === 'probe') tabCoordinationMessage('heartbeat');
        notifyTabCoordination();
      };
      tabChannel.postMessage({type:'probe',tabId:sessionTabId(),time:now()});
      tabCoordinationMessage('heartbeat');
      tabHeartbeatTimer = setInterval(function () {
        var changed = pruneTabPeers();
        tabCoordinationMessage('heartbeat');
        if (changed) notifyTabCoordination();
      }, 4000);
      w.addEventListener('pagehide', function () {
        tabCoordinationMessage('release');
        if (!tabCanWrite()) clearPresenceDisconnectHandles();
        clearInterval(tabHeartbeatTimer);
        tabHeartbeatTimer = 0;
        try { tabChannel.close(); } catch (error) {}
        tabChannel = null;
      }, {once:true});
    } catch (error) {
      tabChannel = null;
    }
  }

  function readSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY) || 'null';
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.code) return null;
      if (!parsed.tabId) {
        parsed.tabId = sessionTabId();
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(parsed));
      }
      return parsed;
    } catch (e) { return null; }
  }

  function saveSession(session) {
    try {
      if (session) {
        session.tabId = sessionTabId();
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        tabCoordinationMessage('heartbeat', session);
      } else {
        var previousRaw = sessionStorage.getItem(SESSION_KEY);
        var previous = null;
        try { previous = previousRaw ? JSON.parse(previousRaw) : null; } catch (error) {}
        tabCoordinationMessage('release', previous);
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {}
  }

  function takeOverTab() {
    var session = readSession(), state = tabCoordinationState();
    if (!session || !state.isSecondary || !state.canTakeover) {
      return Promise.reject(roomError('Другая вкладка с этой игровой идентичностью не найдена.', 'tab-takeover-unavailable'));
    }
    var latestClaim = Object.keys(tabPeers).reduce(function (maximum, tabId) {
      var peer = tabPeers[tabId];
      if (!peer || String(peer.roomCode || '') !== String(session.code || '') || String(peer.uid || '') !== String(session.uid || '')) return maximum;
      return Math.max(maximum, Math.max(0, Number(peer.claimedAt) || 0));
    }, Math.max(0, Number(session.tabClaimedAt) || 0));
    session.tabClaimedAt = Math.max(now(), latestClaim + 1);
    saveSession(session);
    tabCoordinationMessage('takeover', session);
    return Promise.resolve(notifyTabCoordination()).then(function () {
      return api.getSnapshot();
    });
  }

  function generatedCode(length, used) {
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var attempt = 0; attempt < 50; attempt++) {
      var code = '';
      var bytes = new Uint8Array(length);
      if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(bytes);
      else for (var i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
      for (var j = 0; j < length; j++) code += alphabet[bytes[j] % alphabet.length];
      if (!used[code]) return code;
    }
    throw roomError('Не удалось создать уникальный код.', 'code-failed');
  }

  function roomError(message, code, cause, messageUk) {
    var err = new Error(message);
    err.code = code || 'room-error';
    if (cause) err.cause = cause;
    if (messageUk) err.messageUk = String(messageUk);
    return err;
  }

  function safeSpellId(value) {
    var spellId = String(value == null ? '' : value).slice(0, 80);
    if (!spellId || /[.#$\[\]\/\u0000-\u001F\u007F]/.test(spellId) || ['__proto__','prototype','constructor'].indexOf(spellId) >= 0) return '';
    return spellId;
  }

  function automatedSpellProfileById(spellId) {
    var automation = w.ZargotaSpellAutomation;
    if (!automation || typeof automation.catalog !== 'function') return null;
    return automation.catalog().find(function (profile) {
      return profile && String(profile.catalogId || '') === String(spellId || '');
    }) || null;
  }

  function spellAutomationApi() {
    var automation = w.ZargotaSpellAutomation;
    return automation && typeof automation.createResolutionWorkflow === 'function' && typeof automation.recordResolutionResult === 'function' ? automation : null;
  }

  function spellResolutionPlanFor(ability) {
    var automation = w.ZargotaSpellAutomation;
    if (ability && ability.resolutionPlan && ability.resolutionPlan.staged === true) return ability.resolutionPlan;
    return automation && typeof automation.resolutionPlan === 'function' ? automation.resolutionPlan(ability) : null;
  }

  function sanitizeSpellResolutionPlan(ability) {
    var plan = spellResolutionPlanFor(ability), actors = ['player','caster-owner','target-owner','gm','resolver'];
    if (!plan || plan.staged !== true || !Array.isArray(plan.steps)) return null;
    return { version:1, staged:true, steps:plan.steps.slice(0,20).map(function (step, index) {
      step = step && typeof step === 'object' ? step : {};
      return {
        key:String(step.key || ('step-' + index)).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80), kind:String(step.kind || '').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,50),
        formula:/^\d{1,2}d(?:4|6|8|10|12|20|100)(?:[+-]\d{1,3})?$/.test(String(step.formula || '').replace(/\s+/g,'')) ? String(step.formula).replace(/\s+/g,'') : '',
        actor:actors.indexOf(String(step.actor || '')) >= 0 ? String(step.actor) : 'resolver', stat:['str','dex','int','cha','per','con'].indexOf(step.stat) >= 0 ? step.stat : '',
        statOptions:(Array.isArray(step.statOptions) ? step.statOptions : []).filter(function (stat) { return ['str','dex','int','cha','per','con'].indexOf(stat) >= 0; }).slice(0,3), choose:String(step.choose || '') === 'best' ? 'best' : '',
        dc:step.dc == null ? null : Math.max(1,Math.min(40,Number(step.dc)||10)), compare:String(step.compare || '').slice(0,40), when:String(step.when || '').slice(0,60),
        perTarget:step.perTarget === true, gmEditable:step.gmEditable === true, shared:step.shared === true, sharedByOutcome:step.sharedByOutcome === true,
        addStat:['str','dex','int','cha','per','con'].indexOf(step.addStat) >= 0 ? step.addStat : '', unresistable:step.unresistable === true,
        rollMode:['advantage','disadvantage'].indexOf(String(step.rollMode||''))>=0?String(step.rollMode):'normal',
        allowed:(Array.isArray(step.allowed)?step.allowed:[]).map(function(value){return String(value).slice(0,60);}).slice(0,12),label:String(step.label||'').slice(0,180),labelUk:String(step.labelUk||'').slice(0,180)
      };
    }) };
  }

  function sanitizeSpellLearningPlan(spellId) {
    var automation=w.ZargotaSpellAutomation,profile=automatedSpellProfileById(spellId),plan=automation&&profile&&typeof automation.learningPlan==='function'?automation.learningPlan(profile):null;
    if(!plan||!Array.isArray(plan.checks)||!plan.checks.length)return null;
    var check=plan.checks[0]||{},failure=plan.failure&&typeof plan.failure==='object'?plan.failure:{},retry=plan.retry&&typeof plan.retry==='object'?plan.retry:{};
    var damageFormula=String(failure.damageFormula||'').replace(/\s+/g,''),validFormula=function(value){return/^\d{1,2}d(?:4|6|8|10|12|20|100)(?:[+-]\d{1,3})?$/.test(value);};
    return {
      version:1,type:String(plan.type||'study').slice(0,30),durationMinutes:Math.max(0,Math.min(10080,Number(plan.durationMinutes)||0)),
      check:{statOptions:(Array.isArray(check.statOptions)?check.statOptions:[]).filter(function(stat){return['str','dex','int','cha','per','con'].indexOf(stat)>=0;}).slice(0,3),choose:String(check.choose||'')==='best'?'best':'',dc:Math.max(1,Math.min(40,Number(check.dc)||10)),successesRequired:Math.max(1,Math.min(10,Number(check.successesRequired)||1))},
      retry:{kind:String(retry.kind||'rest').slice(0,30),requires:(Array.isArray(retry.requires)?retry.requires:[]).map(function(value){return String(value).slice(0,80);}).slice(0,8)},
      failure:{
        damageFormula:validFormula(damageFormula)?damageFormula:'',damageFormulaChoices:(Array.isArray(failure.damageFormulaChoices)?failure.damageFormulaChoices:[]).map(function(value){return String(value).replace(/\s+/g,'');}).filter(validFormula).slice(0,4),gmChoosesFormula:failure.gmChoosesFormula===true,
        damageType:String(failure.damageType||'').slice(0,40),flatSelfDamage:Math.max(0,Math.min(999,Number(failure.flatSelfDamage)||0)),maxFailures:Math.max(0,Math.min(20,Number(failure.maxFailures)||0)),lockCatalogForCharacter:failure.lockCatalogForCharacter===true,
        consequences:(Array.isArray(failure.consequences)?failure.consequences:[]).map(function(value){return String(value).slice(0,100);}).slice(0,12),
        consequenceChoices:(Array.isArray(failure.consequenceChoices)?failure.consequenceChoices:[]).map(function(choice){choice=choice&&typeof choice==='object'?choice:{};var penalty=choice.statPenalty&&typeof choice.statPenalty==='object'?choice.statPenalty:{};return{key:String(choice.key||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80),label:String(choice.label||'').slice(0,180),labelUk:String(choice.labelUk||choice.label||'').slice(0,180),flatSelfDamage:Math.max(0,Math.min(999,Number(choice.flatSelfDamage)||0)),consequences:(Array.isArray(choice.consequences)?choice.consequences:[]).map(function(value){return String(value).slice(0,100);}).slice(0,8),statPenalty:penalty.stat&&penalty.amount?{stat:['str','dex','int','cha','per','con'].indexOf(penalty.stat)>=0?penalty.stat:'',amount:Math.max(-10,Math.min(10,Number(penalty.amount)||0)),until:String(penalty.until||'').slice(0,40)}:null};}).filter(function(choice){return choice.key&&(choice.flatSelfDamage||choice.statPenalty||choice.consequences.length);}).slice(0,6),
        temporaryEffects:(Array.isArray(failure.temporaryEffects)?failure.temporaryEffects:[]).map(function(effect){effect=effect&&typeof effect==='object'?effect:{};return{kind:['attack-penalty','initiative-penalty','learning-check-penalty','range-penalty','one-eye-blind','spell-disabled'].indexOf(String(effect.kind||''))>=0?String(effect.kind):'',stat:['str','dex','int','cha','per','con'].indexOf(String(effect.stat||''))>=0?String(effect.stat):'',amount:Math.max(-10,Math.min(10,Number(effect.amount)||0)),until:['next-attack','next-learning-check','next-battle','rest'].indexOf(String(effect.until||''))>=0?String(effect.until):'',label:String(effect.label||'').slice(0,180),labelUk:String(effect.labelUk||effect.label||'').slice(0,180)};}).filter(function(effect){return effect.kind&&effect.amount&&effect.until;}).slice(0,6),
        statPenalty:failure.statPenalty&&typeof failure.statPenalty==='object'?{stat:['str','dex','int','cha','per','con'].indexOf(failure.statPenalty.stat)>=0?failure.statPenalty.stat:'',amount:Math.max(-10,Math.min(10,Number(failure.statPenalty.amount)||0)),until:String(failure.statPenalty.until||'').slice(0,30)}:null,
        critical:failure.critical&&typeof failure.critical==='object'?{naturalMax:Math.max(0,Math.min(20,Number(failure.critical.naturalMax)||0)),totalBelow:Math.max(-20,Math.min(100,Number(failure.critical.totalBelow)||0)),consequence:String(failure.critical.consequence||'').slice(0,100)}:null
      }
    };
  }

  function equippedSpellModifierSources(character) {
    character = character && typeof character === 'object' ? character : {};
    var seen={};return [].concat(
      (Array.isArray(character.equipItems) ? character.equipItems : []).filter(function (item) { return item && item.equipped !== false; }),
      (Array.isArray(character.inventoryItems) ? character.inventoryItems : []).filter(function (item) { return item && item.equipped === true; })
    ).filter(function(item,index){var key=String(item&& (item.instanceId||item.id) || ('item-'+index));if(seen[key])return false;seen[key]=true;return true;}).slice(0,80);
  }

  function combatBattleScopeKey(combat) {
    var stamp=combat&&combat.active?Number(combat.battleStartedAt||combat.startedAt||0):0;return stamp?'battle-'+stamp:'';
  }

  function concentrationBonusDice(character, combat) {
    character=character&&typeof character==='object'?character:{};var dice=[],usage=character.abilityUsage&&typeof character.abilityUsage==='object'?character.abilityUsage:{},scopeKey=combatBattleScopeKey(combat);
    equippedSpellModifierSources(character).forEach(function(source,sourceIndex){var sourceId=String(source&&(source.instanceId||source.id)||('source-'+sourceIndex));[].concat(source&&source.effects||source&&source.modifiers||[]).forEach(function(effect,effectIndex){var formula=String(effect&&effect.dice||'').replace(/\s+/g,''),effectId=String(effect&&effect.id||('concentration-'+effectIndex)),charges=Math.max(0,Number(effect&&effect.charges)||0),resourceKey=('item-effect-'+sourceId+'-'+effectId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100),state=usage[resourceKey]&&typeof usage[resourceKey]==='object'?usage[resourceKey]:{},used=Math.max(0,Number(state.used)||0);if(effect&&effect.frequency==='combat'&&scopeKey&&String(state.scopeKey||'')!==scopeKey)used=0;if(effect&&effect.operation==='add-die-to-concentration-check'&&(/^\d{1,2}d(?:4|6|8|10|12|20|100)(?:[+-]\d{1,3})?$/.test(formula))&&(!charges||used<charges))dice.push({id:effectId,sourceId:sourceId,sourceName:String(source.name||source.label||'Предмет'),formula:formula,frequency:String(effect.frequency||''),charges:charges,resourceKey:resourceKey,scopeKey:effect.frequency==='combat'?scopeKey:''});});});return dice.slice(0,8);
  }

  function breakConcentrationSource(room, order, sourceId) {
    sourceId=String(sourceId||'');var touched=[];if(!sourceId)return{order:order,touched:touched};
    order=order.map(function(entry,index){entry=Object.assign({},entry);var effects=Array.isArray(entry.statusEffects)?entry.statusEffects:[],removed=effects.filter(function(effect){return effect&&String(effect.sourceId||'')===sourceId;});if(removed.length){entry.statusEffects=effects.filter(function(effect){return !effect||String(effect.sourceId||'')!==sourceId;});var activeKeys=entry.statusEffects.map(normalizeCombatStatusKey);entry.statuses=combatStatusKeys(entry).filter(function(key){return !removed.some(function(effect){return normalizeCombatStatusKey(effect)===key;})||activeKeys.indexOf(key)>=0;});touched.push(index);}if(entry.concentration&&String(entry.concentration.sourceId||'')===sourceId){entry.concentration=null;if(touched.indexOf(index)<0)touched.push(index);}return entry;});
    if(room&&room.combat&&Array.isArray(room.combat.spellZones))room.combat.spellZones=room.combat.spellZones.filter(function(zone){return !zone||String(zone.sourceId||'')!==sourceId;});
    return{order:order,touched:touched};
  }

  function syncConcentrationBreakRoom(room, order, touched) {
    [].concat(touched||[]).forEach(function(index){var entry=order[index];if(!entry)return;if(entry.uid&&room.members&&room.members[entry.uid]&&room.members[entry.uid].character){room.members[entry.uid].character.statuses=entry.statuses||[];room.members[entry.uid].character.statusEffects=entry.statusEffects||[];}function sync(tokens){(Array.isArray(tokens)?tokens:[]).forEach(function(token){if(token&&entry.tokenId&&String(token.id)===String(entry.tokenId)){token.statuses=entry.statuses||[];token.statusEffects=entry.statusEffects||[];}});}sync(room.scene&&room.scene.tokens);Object.keys(room.zones||{}).forEach(function(zoneId){sync(room.zones[zoneId]&&room.zones[zoneId].tokens);});});
  }

  function createConcentrationCheck(room, target, hpDamage, stamp) {
    var source=target&&target.concentration&&String(target.concentration.sourceId||'');if(!source||Math.max(0,Number(hpDamage)||0)<=0)return null;var member=target.uid&&room.members&&room.members[target.uid],bonusDice=concentrationBonusDice(member&&member.character,room&&room.combat);return{id:'concentration-check-'+stamp+'-'+Math.random().toString(36).slice(2,8),status:'roll-requested',uid:String(target.uid||''),targetKey:String(target.key||''),name:String(target.name||'Участник'),portrait:String(target.portrait||''),sourceId:source,abilityName:String(target.concentration&&target.concentration.name||'заклинание'),dc:Math.max(10,Math.floor(Math.max(0,Number(hpDamage)||0)/2)),hpDamage:Math.max(0,Number(hpDamage)||0),bonusDice:bonusDice,createdAt:stamp};
  }

  function combatWorkflowTargets(room, targetKeys) {
    var order = room && room.combat && Array.isArray(room.combat.order) ? room.combat.order : [];
    return [].concat(targetKeys || []).map(function (targetKey, index) {
      targetKey = String(targetKey || '').slice(0,160);
      var entry = order.find(function (candidate) { return candidate && String(candidate.key || '') === targetKey; }) || {};
      return { key:targetKey || ('target-' + index), uid:String(entry.uid || '').slice(0,128), name:String(entry.name || 'Цель').slice(0,160) };
    }).filter(function (target) { return target.key; });
  }

  function actionRequestAwaitsResolution(request) {
    return !!(request && ['pending','roll-requested','roll-result','damage-requested','damage-roll-requested','resolved','ability-attack-ready','ability-attack-result','ability-damage-ready','ability-damage-result','ability-workflow-roll-ready','ability-workflow-external-ready','ability-workflow-gate-ready','ability-workflow-step-result','ability-workflow-result','learning-roll-ready','learning-roll-result','learning-failure-roll-ready','learning-failure-choice','learning-failure-result'].indexOf(String(request.status || '')) >= 0);
  }

  function combatWorkflowBusyRequest(request) {
    return !!(request && (String(request.status || '') === 'approved' || actionRequestAwaitsResolution(request)));
  }

  function activateCombatAbilityWorkflow(room, requestUid, request, stamp, configuredBy) {
    var workflow = request && request.abilityResolution && request.abilityResolution.workflow, active = workflow && [].concat(workflow.assignments || []).find(function (assignment) { return assignment && assignment.id === workflow.activeAssignmentId && assignment.status === 'active'; });
    if (!workflow || workflow.status === 'ready-to-apply' || !active) {
      request.status = 'ability-workflow-result';request.stage = 'workflow-ready-to-apply';request.rollError = null;return { ok:true, request:request };
    }
    request.abilityResolution.activeRoll = active;
    if (!active.formula) {
      request.status = 'ability-workflow-gate-ready';request.stage = 'waiting-gm-gate';return { ok:true, request:request };
    }
    if (active.ownerUid && active.ownerUid !== requestUid) {
      var targetMember = room.members && room.members[active.ownerUid];
      if (!targetMember || !targetMember.character) return { ok:false, code:'player-required' };
      if (combatWorkflowBusyRequest(targetMember.actionRequest)) return { ok:false, code:'request-busy' };
      var selectedSaveDisadvantage=(workflow.itemLedger||[]).some(function(item){return item&&item.selected===true&&item.stage==='save'&&item.operation==='impose-disadvantage'&&(!item.targetKey||item.targetKey===active.targetKey);});if(selectedSaveDisadvantage)active.rollMode='disadvantage';
      var statKey = ['str','dex','int','cha','per','con'].indexOf(active.stat) >= 0 ? active.stat : (active.statOptions && active.statOptions[0]) || 'con', dc = Math.max(1, Math.min(40, Number(active.dc) || 10)), labels = {str:'Сила',dex:'Ловкость',int:'Интеллект',cha:'Харизма',per:'Восприятие',con:'Выносливость'}, labelsUk={str:'Сила',dex:'Спритність',int:'Інтелект',cha:'Харизма',per:'Сприйняття',con:'Витривалість'};
      targetMember.actionRequest = {
        id:'spell-save-' + String(request.id || stamp).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100) + '-' + String(active.id || '').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80), uid:active.ownerUid,
        name:active.targetName || targetMember.character.name || targetMember.name || 'Герой', portrait:targetMember.character.portrait || '', actionKind:'saving-throw', status:'roll-requested', stage:'waiting-roll',
        text:'Спасбросок заклинания: ' + labels[statKey] + ' · DC ' + dc, textUk:'Ряткидок закляття: ' + labelsUk[statKey] + ' · СК ' + dc,
        createdAt:stamp, rollRequestedAt:stamp,
        spellLink:{ casterUid:requestUid, casterRequestId:String(request.id || ''), assignmentId:String(active.id || ''), automationKey:String(request.ability && request.ability.automationKey || '') },
        resolution:{ mode:'saving-throw', rollMode:String(active.rollMode || 'normal'), statKey:statKey, actorStat:statKey, dc:dc, bonus:Number(active.bonus) || 0, removeStatus:'', targetKey:String(active.targetKey || ('member:' + active.ownerUid)), configuredAt:stamp, configuredBy:configuredBy }
      };
      request.status = 'ability-workflow-external-ready';request.stage = 'waiting-target-roll';return { ok:true, request:request, externalUid:active.ownerUid };
    }
    request.status = 'ability-workflow-roll-ready';request.stage = active.ownerRole === 'master' ? 'waiting-master-roll' : 'waiting-caster-roll';return { ok:true, request:request };
  }

  function combatAbilityWorkflowApproved(request, targetKeys) {
    var ability=request&&request.ability||{},workflow=request&&request.abilityResolution&&request.abilityResolution.workflow,assignments=[].concat(workflow&&workflow.assignments||[]),targets=[].concat(targetKeys||[]),results=[],sourceDamage=null,collisionRoll=null;
    function resolved(stepKey,targetKey){return assignments.find(function(assignment){return assignment&&assignment.status==='resolved'&&assignment.stepKey===stepKey&&(assignment.shared===true||!targetKey||!assignment.targetKey||assignment.targetKey===targetKey);});}
    function rollTotal(assignment){return Math.max(0,Number(assignment&&assignment.result&&(assignment.result.total==null?assignment.result.rolledTotal:assignment.result.total))||0);}
    function rollValues(assignment){return [].concat(assignment&&assignment.result&&(assignment.result.rolls||assignment.result.baseRolls)||[]).map(function(value){return Math.max(1,Math.min(100,Math.floor(Number(value)||1)));}).slice(0,40);}
    var source=resolved('source-damage');if(source)sourceDamage={total:rollTotal(source),rolls:rollValues(source),formula:String(source.result&&source.result.formula||source.formula||'')};
    var collision=resolved('collision-damage');if(collision)collisionRoll={total:rollTotal(collision),rolls:rollValues(collision),formula:String(collision.result&&collision.result.formula||collision.formula||'')};
    targets.forEach(function(targetKey){
      targetKey=String(targetKey||'');var attack=resolved('attack',targetKey),save=resolved('saves',targetKey)||resolved('save',targetKey),successDamage=resolved('success-damage'),failDamage=resolved('fail-damage'),damageAssignment=resolved('damage'),healing=resolved('healing'),tempHp=resolved('temp-hp'),penalty=resolved('penalty'),secondary=resolved('secondary-saves',targetKey),shockConsequence=resolved('shock-consequence',targetKey),durationAssignment=resolved('status-duration',targetKey),primary=attack||save,success=primary&&primary.result?primary.result.success!==false:true,damageSource=successDamage&&success?successDamage:failDamage&&!success?failDamage:damageAssignment,rawDamage=rollTotal(damageSource),conditionalSave=ability.conditionalStatusSaveStep?resolved(String(ability.conditionalStatusSaveStep),targetKey):null,statusDuration=ability.statusDurationRollMode==='d6-half-up'&&durationAssignment?Math.max(1,Math.ceil(rollTotal(durationAssignment)/2)):0,applyConditionalStatus=success&&(!conditionalSave||conditionalSave.result&&conditionalSave.result.success===false);
      if(!attack&&save&&success&&ability.halfOnSave)rawDamage=Math.floor(rawDamage/2);else if(!attack&&save&&success&&!ability.successDamageFormula)rawDamage=0;
      results.push({
        key:targetKey,roll:primary&&primary.result&&primary.result.roll,rolls:primary&&primary.result&&primary.result.rolls||[],rollMode:primary&&primary.result&&primary.result.rollMode||'normal',modifier:Number(primary&&primary.result&&primary.result.modifier)||0,itemBonus:Number(primary&&primary.result&&primary.result.itemBonus)||0,total:Number(primary&&primary.result&&primary.result.total)||0,dc:Number(primary&&primary.result&&primary.result.dc)||0,success:!!success,
        rawDamage:rawDamage,damage:rawDamage,damageRolls:rollValues(damageSource),heal:rollTotal(healing),healRolls:rollValues(healing),tempHp:rollTotal(tempHp),tempHpRolls:rollValues(tempHp),attackPenalty:rollTotal(penalty),penaltyRolls:rollValues(penalty),secondarySave:secondary&&secondary.result||null,secondaryConsequence:String(shockConsequence&&shockConsequence.result&&shockConsequence.result.value||''),conditionalSave:conditionalSave&&conditionalSave.result||null,statusDuration:applyConditionalStatus?statusDuration:0,
        statuses:(ability.conditionalStatusSaveStep?applyConditionalStatus:(save?!success:success))?combatAutomationPrescribedStatusKeys(ability):[]
      });
    });
    return { results:results, sourceDamage:sourceDamage, collisionRoll:collisionRoll, itemLedger:[].concat(workflow&&workflow.itemLedger||[]) };
  }

  function canonicalizeRequestedSpell(member, details) {
    details = details && typeof details === 'object' ? details : {};
    var key = String(details.key || ''), isSpell = String(details.kind || '') === 'spell' || key.indexOf('spell-') === 0;
    if (!isSpell) return details;
    var spellId = safeSpellId(details.sourceId || (key.indexOf('spell-') === 0 ? key.slice(6) : ''));
    if (!spellId) throw roomError('Не удалось определить заклинание из книги героя.', 'spell-invalid', null, 'Не вдалося визначити закляття з книги героя.');
    var character = member && member.character || {}, spellRefs = Array.isArray(character.spellRefs) ? character.spellRefs : [];
    if (!spellRefs.some(function (id) { return String(id) === spellId; })) {
      throw roomError('Этого заклинания нет в книге героя.', 'spell-not-owned', null, 'Цього закляття немає в книзі героя.');
    }
    if (!character.spellsLearned || character.spellsLearned[spellId] !== true) {
      throw roomError('Сначала изучите это заклинание.', 'spell-not-learned', null, 'Спочатку вивчіть це закляття.');
    }
    if ((Array.isArray(character.spellLearningEffects) ? character.spellLearningEffects : []).some(function (effect) {
      return effect && String(effect.kind || '') === 'spell-disabled' && String(effect.until || '') === 'rest' && String(effect.spellId || '') === spellId;
    })) {
      throw roomError('После неудачного ритуала это заклинание недоступно до отдыха.', 'spell-disabled-until-rest', null, 'Після невдалого ритуалу це закляття недоступне до відпочинку.');
    }
    var prepared = character.preparedSpells && typeof character.preparedSpells === 'object' ? character.preparedSpells : {}, preparedTypes = ['kodex','folio','obrad'];
    if (!preparedTypes.some(function (type) {
      return Array.isArray(prepared[type]) && prepared[type].some(function (id) { return String(id) === spellId; });
    })) {
      throw roomError('Сначала подготовьте это заклинание в Сумке героя.', 'spell-not-prepared', null, 'Спочатку підготуйте це закляття в Сумці героя.');
    }
    var canonical = automatedSpellProfileById(spellId);
    if (!canonical) return Object.assign({}, details, { sourceId:spellId, kind:'spell' });
    if (canonical.triggeredOnly === true) {
      throw roomError('Эта способность срабатывает автоматически по своему условию и не разыгрывается как обычное действие.', 'spell-trigger-only', null, 'Ця здібність спрацьовує автоматично за своєю умовою і не розігрується як звичайна дія.');
    }
    var resolved = Object.assign({}, canonical, {
      key:'spell-' + spellId.replace(/[^a-zA-Z0-9_-]/g, ''), sourceId:spellId, kind:'spell',
      resourceKey:'spell-' + spellId.replace(/[^a-zA-Z0-9_-]/g, ''), resourceMax:Math.max(0, Number(canonical.maxUses) || 0),
      targeting:details.targeting && typeof details.targeting === 'object' ? details.targeting : {}, playbackMode:''
    });
    if (canonical.automationKey === 'lightning-lasso-v1') {
      var lassoVariant = (canonical.playbackVariants || []).find(function (variant) { return variant && variant.key === details.playbackVariant; }) || (canonical.playbackVariants || [])[0];
      resolved.playbackVariant = lassoVariant && lassoVariant.key || 'restrain';
      resolved.pullCells = Math.max(0, Number(lassoVariant && lassoVariant.pullCells) || 0);
      resolved.statuses = [].concat(lassoVariant && lassoVariant.statuses || []);
    }
    if (canonical.automationKey === 'pseudo-life-v1') {
      var pseudoVariant = (canonical.playbackVariants || []).find(function (variant) { return variant && variant.key === details.playbackVariant; }) || (canonical.playbackVariants || [])[0];
      resolved.playbackVariant = pseudoVariant && pseudoVariant.key || 'roll';
      resolved.tempHpFormula = String(pseudoVariant && pseudoVariant.tempHpFormula || '');
      resolved.tempHpFixed = Math.max(0, Number(pseudoVariant && pseudoVariant.tempHpFixed) || 0);
    }
    if (canonical.automationKey === 'energy-protection-v1') {
      var energy = (canonical.energyOptions || []).find(function (option) { return option && option.key === details.energyResistance; }) || (canonical.energyOptions || [])[0];
      resolved.energyResistance = String(energy && energy.key || 'fire');
      resolved.energyLabel = String(energy && energy.label || 'Огонь');
      resolved.energyLabelUk = String(energy && energy.labelUk || 'Вогонь');
    }
    if (canonical.effectKind === 'summon') {
      var summon = (canonical.summonVariants || []).find(function (variant) { return variant && variant.key === details.summonVariant; }) || (canonical.summonVariants || [])[0];
      var summonCount = Math.max(1, Math.min(Math.max(1, Number(summon && summon.maxCount) || 1), Number(details.summonCount) || 1));
      resolved.summonVariant = String(summon && summon.key || 'skeleton');
      resolved.summonName = String(summon && summon.label || 'Скелет');
      resolved.summonNameUk = String(summon && summon.labelUk || 'Скелет');
      resolved.summonCount = summonCount;
      resolved.summonHp = Math.max(1, Number(summon && summon.averageHp) || 1);
      resolved.summonAc = Math.max(0, Number(summon && summon.ac) || 10);
      resolved.summonSpeed = Math.max(0, Number(summon && summon.speed) || 6);
      resolved.summonInitiative = Math.max(-20, Math.min(20, Number(summon && summon.initiative) || 0));
      resolved.summonChargeCost = Math.max(1, Number(summon && summon.chargeCost) || 1) * summonCount;
      resolved.summonRequirementsConfirmed = details.summonRequirementsConfirmed === true;
    }
    if (canonical.automationKey === 'sweeping-strike-v1') {
      var weaponProfiles = Array.isArray(character.weaponProfiles) ? character.weaponProfiles : [];
      var weaponId = String(details.weaponId || '').slice(0,160);
      var weapon = weaponProfiles.find(function (profile) {
        return profile && String(profile.id || '') === weaponId && Number(profile.handsRequired) === 2 && combatRangeCells(profile.range || '1 клетка') <= 1;
      });
      if (!weapon) throw roomError('Для «Размашистого удара» выберите экипированное двуручное оружие ближнего боя.', 'combat-weapon-invalid', null, 'Для «Розмашистого удару» оберіть споряджену дворучну зброю ближнього бою.');
      var weaponFormula = normalizeCombatFormula(weapon.damageFormula || '1d4') || '1d4';
      var weaponStat = ['str','dex','int','cha','per','con'].indexOf(String(weapon.stat || '')) >= 0 ? String(weapon.stat) : 'str';
      resolved.weaponId = String(weapon.id || '').slice(0,160);
      resolved.weaponName = String(weapon.name || 'Двуручное оружие').slice(0,120);
      resolved.weaponMode = 'two-handed-melee';
      resolved.attackStat = weaponStat;
      resolved.damageFormula = weaponFormula;
      resolved.damageType = String(weapon.damageType || 'physical').slice(0,50);
      resolved.resolutionPlan = Object.assign({}, canonical.resolutionPlan, { steps:(canonical.resolutionPlan.steps || []).map(function (step) {
        if (step.key === 'attack') return Object.assign({}, step, { stat:weaponStat });
        if (step.key === 'damage') return Object.assign({}, step, { formula:weaponFormula, addStat:weaponStat });
        return Object.assign({}, step);
      }) });
    }
    if (canonical.automationKey === 'storm-arrow-v1') {
      var bowProfiles = Array.isArray(character.weaponProfiles) ? character.weaponProfiles : [];
      var bowId = String(details.weaponId || '').slice(0,160);
      var bow = bowProfiles.find(function (profile) { return profile && String(profile.id || '') === bowId && combatWeaponIsRanged(profile); });
      if (!bow) throw roomError('Для «Стрелы-бури» выберите экипированное дальнобойное оружие.', 'combat-weapon-invalid', null, 'Для «Стріли-бурі» оберіть споряджену далекобійну зброю.');
      var bowFormula = normalizeCombatFormula(bow.damageFormula || '1d6') || '1d6';
      var bowStat = ['str','dex','int','cha','per','con'].indexOf(String(bow.stat || '')) >= 0 ? String(bow.stat) : 'dex';
      resolved.weaponId = String(bow.id || '').slice(0,160);
      resolved.weaponName = String(bow.name || 'Дальнобойное оружие').slice(0,120);
      resolved.weaponNameUk = String(bow.nameUk || bow.name || 'Далекобійна зброя').slice(0,120);
      resolved.weaponMode = 'ranged';
      resolved.attackStat = bowStat;
      resolved.attackRollMode = 'disadvantage';
      resolved.damageRollMode = 'disadvantage';
      resolved.damageFormula = bowFormula;
      resolved.damageType = String(bow.damageType || 'pierce').slice(0,50);
      resolved.rangeCells = Math.max(0, Math.min(100, combatRangeCells(bow.range || bow.rangeCells || '1 клетка')));
      resolved.lockRemainingTurn = true;
      resolved.resolutionPlan = Object.assign({}, canonical.resolutionPlan, { steps:(canonical.resolutionPlan.steps || []).map(function (step) {
        if (step.key === 'attack') return Object.assign({}, step, { stat:bowStat, rollMode:'disadvantage' });
        if (step.key === 'damage') return Object.assign({}, step, { formula:bowFormula, addStat:bowStat, rollMode:'disadvantage' });
        return Object.assign({}, step);
      }) });
    }
    return resolved;
  }

  function friendlyFirebaseError(error) {
    var code = error && error.code || '';
    if (code === 'tab-read-only') return error;
    if (code.indexOf('permission-denied') >= 0) return roomError('Firebase отклонил действие. Обновите страницу и попробуйте снова.', code, error);
    if (code.indexOf('network-request-failed') >= 0) return roomError('Нет связи с Firebase. Проверьте интернет.', code, error);
    return roomError('Сетевая комната временно недоступна.', code || 'firebase-error', error);
  }

  function membersOf(room, role) {
    return Object.keys((room && room.members) || {}).map(function (id) {
      return room.members[id];
    }).filter(function (member) { return member && (!role || member.role === role); });
  }

  function pendingOf(room) {
    return Object.keys((room && room.pending) || {}).map(function (code) {
      return room.pending[code];
    }).filter(function (pending) {
      return pending && String(pending.uid || '') !== String(room && room.masterUid || '');
    });
  }

  function mergeAppliedDeliveryIds(first, second) {
    var result = [], seen = Object.create(null);
    [].concat(Array.isArray(first) ? first : [], Array.isArray(second) ? second : []).forEach(function (rawId) {
      var id = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 180);
      if (!id || seen[id]) return;
      seen[id] = true;
      result.push(id);
    });
    return result.slice(-120);
  }

  function portableImageData(value, maxLength) {
    var data = String(value || '');
    var max = Math.max(24000, Number(maxLength) || 120000);
    return data.length <= max && /^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(data) ? data : '';
  }

  function sharedImageSource(source, thumbnail, maxLength) {
    var portable = portableImageData(thumbnail, maxLength) || portableImageData(source, maxLength);
    if (portable) return portable;
    var path = String(source || '').trim().slice(0, 2000);
    return /^(?:https?:\/\/|\/?(?:images|assets)\/)[^"'<>]*$/i.test(path) ? path : '';
  }

  function sessionInventoryItems(value, limit) {
    var sourceItems=Array.isArray(value)?value:[];
    return sourceItems.slice(0,limit||40).map(function(item){
      if(!item||typeof item!=='object')return item;
      var next={};try{next=JSON.parse(JSON.stringify(item));}catch(e){return null;}
      next.image=sharedImageSource(item.image,item.imageThumb,90000);delete next.imageThumb;delete next.heroArt;delete next.cinematicArt;return next;
    }).filter(Boolean);
  }

  function characterSnapshot(character) {
    function portableImageData(value, maxLength) {
      var data = String(value || '');
      var max = Math.max(24000, Number(maxLength) || 120000);
      return data.length <= max && /^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(data) ? data : '';
    }
    function sharedImageSource(source, thumbnail, maxLength) {
      var portable = portableImageData(thumbnail, maxLength) || portableImageData(source, maxLength);
      if (portable) return portable;
      var path = String(source || '').trim().slice(0, 2000);
      return /^(?:https?:\/\/|\/?(?:images|assets)\/)[^"'<>]*$/i.test(path) ? path : '';
    }
    function metricNumber(value, fallback) {
      var match = String(value == null ? '' : value).match(/-?\d+(?:[.,]\d+)?/);
      var parsed = match ? Number(match[0].replace(',', '.')) : Number(fallback);
      return isFinite(parsed) ? parsed : 0;
    }
    function sessionDamageFormula(value) {
      var source=String(value||'').toLowerCase().replace(/[дd]/g,'d').replace(/[−–—]/g,'-').replace(/\s+/g,'');
      var match=source.match(/(\d{1,2})d(\d{1,3})([+-]\d+)?/i);
      return match ? match[1]+'d'+match[2]+(match[3]||'') : '1d4';
    }
    function stripHeavy(value) {
      if (typeof value === 'string') return /^(?:data|blob):/i.test(value) ? '' : value;
      if (Array.isArray(value)) return value.map(stripHeavy);
      if (!value || typeof value !== 'object') return value;
      var result = {};
      Object.keys(value).forEach(function (key) {
        if (key === 'heroArt' || key === 'cinematicArt') return;
        result[key] = stripHeavy(value[key]);
      });
      return result;
    }
    function clean(value, fallback) {
      try { return stripHeavy(JSON.parse(JSON.stringify(value == null ? fallback : value))); }
      catch (e) { return fallback; }
    }
    function cleanText(value, limit) {
      var text = String(value == null ? '' : value);
      if (/^(?:data|blob):/i.test(text)) return '';
      return text.slice(0, limit || 2000);
    }
    function cleanJournalImage(value) {
      var image = portableImageData(value, 300000);
      if (image) return image;
      image = String(value == null ? '' : value).trim().slice(0, 2000);
      return /^(?:https?:\/\/|\/?(?:images|assets)\/)[^"'<>]*$/i.test(image) ? image : '';
    }
    function displayEntry(value) {
      if (typeof value === 'string') return cleanText(value, 2000);
      if (!value || typeof value !== 'object') return null;
      var entry = {};
      ['id','skillId','name','title','label','type','icon','description','desc','effect','text','usages','cd'].forEach(function (key) {
        if (value[key] != null) entry[key] = cleanText(value[key], key === 'description' || key === 'desc' || key === 'effect' || key === 'text' ? 4000 : 500);
      });
      ['cdMax','cdUsed'].forEach(function (key) {
        if (value[key] != null) entry[key] = Math.max(0, Math.min(99, Math.floor(Number(value[key]) || 0)));
      });
      return Object.keys(entry).length ? entry : null;
    }
    function displayList(value, limit) {
      return (Array.isArray(value) ? value : []).slice(0, limit || 40).map(displayEntry).filter(Boolean);
    }
    function sessionItems(value, limit) {
      var sourceItems = Array.isArray(value) ? value : [];
      return clean(sourceItems, []).slice(0, limit).map(function (item, index) {
        if (!item || typeof item !== 'object') return item;
        var next = Object.assign({}, item);
        var sourceItem = sourceItems[index] && typeof sourceItems[index] === 'object' ? sourceItems[index] : {};
        next.image = sharedImageSource(sourceItem.image, sourceItem.imageThumb, 90000);
        delete next.imageThumb;
        delete next.heroArt;
        delete next.cinematicArt;
        return next;
      });
    }
    function sessionJournalEntries(value) {
      var seen = Object.create(null);
      return (Array.isArray(value) ? value : []).slice().sort(function (a, b) {
        return Number(a && (a.updatedAt || a.createdAt) || 0) - Number(b && (b.updatedAt || b.createdAt) || 0);
      }).slice(-80).map(function (raw) {
        if (!raw || typeof raw !== 'object') return null;
        var journalId = cleanText(raw.journalId, 120).replace(/[^a-zA-Z0-9_-]/g, '');
        if (!journalId || seen[journalId]) return null;
        seen[journalId] = true;
        return {
          journalId:journalId,
          questId:cleanText(raw.questId, 100).replace(/[^a-zA-Z0-9_-]/g, ''),
          title:cleanText(raw.title, 200),
          text:cleanText(raw.text, 12000),
          icon:cleanText(raw.icon, 12),
          image:cleanJournalImage(raw.image),
          imageFit:String(raw.imageFit || '') === 'cover' ? 'cover' : 'contain',
          kind:cleanText(raw.kind, 40),
          status:['new','active','completed','failed'].indexOf(String(raw.status || '')) >= 0 ? String(raw.status) : '',
          importance:String(raw.importance || '') === 'secondary' ? 'secondary' : raw.kind === 'quest' ? 'main' : '',
          questUpdatedAt:Math.max(0, Number(raw.questUpdatedAt) || 0),
          createdAt:Math.max(0, Number(raw.createdAt) || 0),
          updatedAt:Math.max(0, Number(raw.updatedAt) || 0),
          updatedBy:cleanText(raw.updatedBy, 120),
          playerCanDelete:raw.playerCanDelete === true,
          deletedAt:Math.max(0, Number(raw.deletedAt) || 0)
        };
      }).filter(Boolean);
    }
    function sessionProgressionPlan(value) {
      if (!value || typeof value !== 'object') return null;
      var levels = {}, rawLevels = value.levels && typeof value.levels === 'object' ? value.levels : {};
      Object.keys(rawLevels).slice(0, 11).forEach(function (rawLevel) {
        var level = Math.max(1, Math.min(11, Math.floor(Number(rawLevel) || 0)));
        if (!level || String(level) !== String(rawLevel)) return;
        var entry = rawLevels[rawLevel] && typeof rawLevels[rawLevel] === 'object' ? rawLevels[rawLevel] : {};
        var stats = {};
        ['str','dex','int','cha','per','con'].forEach(function (key) {
          stats[key] = Math.max(0, Math.min(20, Math.floor(Number(entry.stats && entry.stats[key]) || 0)));
        });
        levels[String(level)] = {
          stats:stats,
          spellIds:(Array.isArray(entry.spellIds) ? entry.spellIds : []).slice(0, 30).filter(function (id) {
            return typeof id === 'string' || typeof id === 'number';
          }),
          items:(Array.isArray(entry.items) ? entry.items : []).slice(0, 30).map(function (item) {
            if (!item || typeof item !== 'object') return null;
            return {
              id:cleanText(item.id, 120),
              name:cleanText(item.name, 200),
              icon:cleanText(item.icon, 20),
              qty:Math.max(1, Math.min(999, Math.floor(Number(item.qty) || 1)))
            };
          }).filter(Boolean),
          gold:(Array.isArray(entry.gold) ? entry.gold : []).slice(0, 20).map(function (gold) {
            return {
              amount:Math.max(-1000000, Math.min(1000000, Number(gold && gold.amount) || 0)),
              note:cleanText(gold && gold.note, 300)
            };
          }).filter(function (gold) { return gold.amount; }),
          notes:(Array.isArray(entry.notes) ? entry.notes : []).slice(0, 20).map(function (note) {
            return cleanText(note, 1000);
          }).filter(Boolean),
          appliedAt:Math.max(0, Number(entry.appliedAt) || 0)
        };
      });
      return {
        version:Math.max(1, Math.min(10, Math.floor(Number(value.version) || 1))),
        baselineLevel:Math.max(1, Math.min(11, Math.floor(Number(value.baselineLevel) || 1))),
        selectedLevel:Math.max(1, Math.min(11, Math.floor(Number(value.selectedLevel) || 1))),
        levels:levels
      };
    }
    var directItems = [];
    (Array.isArray(character.equipItems) ? character.equipItems : []).forEach(function (item) {
      if (item) directItems.push(Object.assign({}, item, { _sessionEquipped:item.equipped !== false }));
    });
    (Array.isArray(character.inventoryItems) ? character.inventoryItems : []).forEach(function (item) {
      if (item) directItems.push(Object.assign({}, item, { _sessionEquipped:item.equipped === true }));
    });
    var armoryItems = [];
    try { if (typeof w.loadArmoryItems === 'function') armoryItems = w.loadArmoryItems(character) || []; } catch (e) {}
    Object.keys(character.arenaEquipSlots || {}).forEach(function (slot) {
      var id = character.arenaEquipSlots[slot], item = armoryItems.filter(function (candidate) { return candidate && String(candidate.id) === String(id); })[0];
      if (item) directItems.push(Object.assign({}, item, { equipped:true, _sessionEquipped:true, slot:slot }));
    });
    var weaponProfiles = [], weaponSeen = {};
    directItems.forEach(function (item) {
      var equipmentRules=w.ZargotaEquipmentRules||{};
      var weaponKind=typeof equipmentRules.equipmentKind==='function'
        ?equipmentRules.equipmentKind(item)
        :String(item&&item.category||item&&item.cat||'').toLowerCase();
      if (!item || !item._sessionEquipped || weaponKind !== 'weapon') return;
      var formula = sessionDamageFormula(item.damageFormula || item.damage || '');
      var key = String(item.itemId || item.id || item.name || formula); if (weaponSeen[key]) return; weaponSeen[key] = true;
      var weaponSlot=typeof equipmentRules.normalizedEquipmentSlot==='function'?equipmentRules.normalizedEquipmentSlot(item):(item.slot||'mainHand');
      var handsRequired=typeof equipmentRules.itemHandsRequired==='function'?equipmentRules.itemHandsRequired(item):Math.max(1,Math.min(2,Number(item.handsRequired)||1));
      weaponProfiles.push({ id:key, name:item.name || 'Оружие', damageFormula:formula, damageType:item.damageType || '', range:item.range || '1 клетка', stat:item.attackStat || item.stat || '', slot:weaponSlot, handsRequired:handsRequired });
    });
    if (!weaponProfiles.length) weaponProfiles.push({ id:'improvised', name:'Импровизированная атака', damageFormula:'1d4', damageType:'Дробящий', range:'1 клетка', stat:'str', slot:'mainHand', handsRequired:1 });
    var rawEquipmentCache = character._equipBonusCache || character.equipmentBonuses || {};
    var rawEquipmentStatBonuses = rawEquipmentCache.statBonuses && typeof rawEquipmentCache.statBonuses === 'object'
      ? rawEquipmentCache.statBonuses
      : {};
    var rawEquipmentBonuses = {
      acBonus:Number(rawEquipmentCache.acBonus) || 0,
      hpBonus:Number(rawEquipmentCache.hpBonus) || 0,
      speedBonus:Number(rawEquipmentCache.speedBonus) || 0,
      initiativeBonus:Number(rawEquipmentCache.initiativeBonus) || 0,
      statBonuses:{
        str:Number(rawEquipmentStatBonuses.str) || 0,dex:Number(rawEquipmentStatBonuses.dex) || 0,
        int:Number(rawEquipmentStatBonuses.int) || 0,cha:Number(rawEquipmentStatBonuses.cha) || 0,
        per:Number(rawEquipmentStatBonuses.per) || 0,con:Number(rawEquipmentStatBonuses.con) || 0
      }
    };
    var rawEquipmentSources = character._equipBonusCache && Array.isArray(character._equipBonusCache.sources)
      ? character._equipBonusCache.sources
      : character.equipmentBonuses && Array.isArray(character.equipmentBonuses.sources)
        ? character.equipmentBonuses.sources
        : [];
    rawEquipmentBonuses.sources = rawEquipmentSources.slice(0, 24).map(function (source) {
      source = source && typeof source === 'object' ? source : {};
      return {
        id:cleanText(source.id, 160),
        source:cleanText(source.source, 30),
        slot:cleanText(source.slot, 40),
        name:cleanText(source.name, 200),
        bonuses:clean(source.bonuses, {})
      };
    });
    var hpMax = Math.max(0, metricNumber(character.hpMax, 0));
    var effectTempHp = (Array.isArray(character.tempEffects) ? character.tempEffects : []).reduce(function (sum, effect) {
      if (!effect || effect.type !== 'hp') return sum;
      return sum + Math.max(0, Number(effect.value) || 0);
    }, 0);
    var tempHp = Math.max(0, Number(character.tempHp == null ? effectTempHp : character.tempHp) || 0);
    tempHp = Math.min(Math.floor(hpMax * 0.5), tempHp);
    var spellRefs = (Array.isArray(character.spellRefs) ? character.spellRefs : []).slice(0, 80).filter(function (id) {
      return typeof id === 'string' || typeof id === 'number';
    });
    var abilityUsage = {}, spellsLearned = {}, preparedSpells = {kodex:[],folio:[],obrad:[]}, preparedSeen = {};
    spellRefs.forEach(function (id) {
      var resourceId = String(id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
      if (resourceId) {
        var state = character.spellCD && character.spellCD[id] || {};
        abilityUsage['spell-' + resourceId] = { used:Math.max(0, Number(state.used) || 0), max:Math.max(0, Number(state.max) || 0), scopeKey:String(state.scopeKey||'').slice(0,120), scopeKind:String(state.scopeKind||'').slice(0,30), availableAt:Math.max(0,Number(state.availableAt)||0), battleScopeKey:String(state.battleScopeKey||'').slice(0,120), battleUsed:Math.max(0,Number(state.battleUsed)||0) };
      }
      var learnedKey = String(id).slice(0, 80);
      if (learnedKey && !/[.#$\[\]\/\u0000-\u001F\u007F]/.test(learnedKey) && ['__proto__','prototype','constructor'].indexOf(learnedKey) < 0) {
        spellsLearned[learnedKey] = !!(character.spellsLearned && character.spellsLearned[id] === true);
      }
    });
    Object.keys(preparedSpells).forEach(function(type){
      var source=character.preparedSpells&&Array.isArray(character.preparedSpells[type])?character.preparedSpells[type]:[];
      source.slice(0,24).forEach(function(rawId){
        var id=String(rawId||'').slice(0,80);
        if(!id||preparedSeen[id]||!spellRefs.some(function(spellId){return String(spellId)===id;})||spellsLearned[id]!==true)return;
        if(/[.#$\[\]\/\u0000-\u001F\u007F]/.test(id)||['__proto__','prototype','constructor'].indexOf(id)>=0)return;
        preparedSeen[id]=true;preparedSpells[type].push(id);
      });
    });
    return {
      id: String(character.id),
      campaignKey: campaignKeyFor(character),
      name: character.name || 'Без имени',
      portrait: sharedImageSource(character.portrait, character.portraitThumb, 140000),
      race: character.race || '',
      klasse: character.klasse || '',
      level: Number(character.level || 1),
      hpCur: Math.max(0, metricNumber(character.hpCur != null ? character.hpCur : character.hpMax, 0)),
      hpMax: hpMax,
      tempHp: tempHp,
      ac: Math.max(0, metricNumber(character.ac, 10)),
      initiative: metricNumber(character.initiative, 0),
      speed: Math.max(0, metricNumber(character.speed, 0)),
      stats: clean(character.stats, {}),
      mastery: clean(Array.isArray(character.mastery) ? character.mastery : [], []).slice(0, 40),
      skills: displayList(character.skills || character.abilities, 40),
      traits: displayList(character.traits, 40),
      spellRefs: spellRefs,
      spellsLearned: clean(spellsLearned, {}),
      spellLearningProgress: clean(character.spellLearningProgress || {}, {}),
      spellLearningEffects: clean(Array.isArray(character.spellLearningEffects) ? character.spellLearningEffects : [], []).slice(0,20),
      preparedSpells: clean(preparedSpells, {kodex:[],folio:[],obrad:[]}),
      weaponProfiles: clean(weaponProfiles, []).slice(0, 12),
      equipmentBonuses: clean(rawEquipmentBonuses, {}),
      resistances: clean(character.resistances || character.damageResistances, []),
      vulnerabilities: clean(character.vulnerabilities || character.damageVulnerabilities, []),
      immunities: clean(character.immunities || character.damageImmunities, []),
      statuses: clean(character.statuses || character.conditions, []),
      statusEffects: clean((character.tempEffects || []).filter(function (effect) { return effect && effect.type === 'status'; }), []).slice(0, 40),
      abilityUsage: clean(abilityUsage, {}),
      inventoryItems: sessionItems(character.inventoryItems, 80),
      equipItems: sessionItems(character.equipItems, 40),
      arenaEquipSlots: clean(character.arenaEquipSlots, {}),
      notes: clean(character.notes || character.journal || character.quests, []),
      battleEcho: cleanText(character.battleEcho, 12000),
      family: clean(Array.isArray(character.family) ? character.family : [], []).slice(0, 80),
      journalEntries: sessionJournalEntries(character.journalEntries),
      appliedDeliveryIds: mergeAppliedDeliveryIds(character._gmDeliveryIds, []),
      biography: cleanText(character.biography || character.bio, 12000),
      quote: cleanText(character.quote, 1000),
      origin: cleanText(character.origin, 500),
      symbol: cleanText(character.symbol, 500),
      god: cleanText(character.god, 500),
      age: cleanText(character.age, 100),
      currentGoal: cleanText(character.currentGoal, 2000),
      progressionPlan: sessionProgressionPlan(character.progressionPlan)
    };
  }

  function campaignKeyFor(character) {
    if (!character) return '';
    return String(character.campaignKey || CAMPAIGN_HERO_KEYS[String(character.id)] || '').slice(0, 40);
  }

  function normalizeSkillUpdateValue(value) {
    if (typeof value === 'string') value = { name:value };
    value = value && typeof value === 'object' ? value : {};
    return {
      name:String(value.name || value.title || '').trim().slice(0, 200),
      type:String(value.type || '').trim().slice(0, 80),
      icon:String(value.icon || '').trim().slice(0, 20),
      description:String(value.description || value.desc || value.effect || value.text || '').slice(0, 4000),
      usages:String(value.usages || value.cd || '').slice(0, 500),
      cdMax:Math.max(0, Math.min(99, Math.floor(Number(value.cdMax) || 0)))
    };
  }

  function skillUpdateSignature(value) {
    return JSON.stringify(normalizeSkillUpdateValue(value));
  }

  function stableSkillId(value, index) {
    var existing = value && typeof value === 'object' && (value.skillId || value.id);
    if (existing) return String(existing).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    var text = normalizeSkillUpdateValue(value).name.toLocaleLowerCase('ru'), hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'skill-' + (hash >>> 0).toString(36) + '-' + Math.max(0, Math.floor(Number(index) || 0));
  }

  function applySkillUpdatePatch(currentSkill, patch, skillId) {
    var normalized = normalizeSkillUpdateValue(patch), next = typeof currentSkill === 'string'
      ? { name:currentSkill }
      : Object.assign({}, currentSkill || {});
    next.skillId = String(skillId || next.skillId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    next.name = normalized.name;
    next.type = normalized.type;
    next.icon = normalized.icon;
    next.description = normalized.description;
    next.usages = normalized.usages;
    next.cdMax = normalized.cdMax;
    if (next.cdUsed != null) next.cdUsed = Math.max(0, Math.min(normalized.cdMax || 99, Math.floor(Number(next.cdUsed) || 0)));
    return next;
  }

  var CHARACTER_FIELD_PATCH_LIMITS = {
    battleEcho:12000,
    notes:12000,
    currentGoal:2000,
    family:80,
    spellRefs:240
  };

  function normalizeCharacterFieldPatch(field, value) {
    field = String(field || '');
    if (!Object.prototype.hasOwnProperty.call(CHARACTER_FIELD_PATCH_LIMITS, field)) return undefined;
    if (field === 'family') return clean(Array.isArray(value) ? value : [], []).slice(0, CHARACTER_FIELD_PATCH_LIMITS.family);
    if (field === 'spellRefs') {
      var seen = {};
      return (Array.isArray(value) ? value : []).map(function (spellId) {
        return String(spellId == null ? '' : spellId).trim().slice(0, 120);
      }).filter(function (spellId) {
        if (!spellId || seen[spellId]) return false;
        seen[spellId] = true;
        return true;
      }).slice(0, CHARACTER_FIELD_PATCH_LIMITS.spellRefs);
    }
    return cleanText(value, CHARACTER_FIELD_PATCH_LIMITS[field]);
  }

  function characterFieldPatchSignature(field, value) {
    var normalized = normalizeCharacterFieldPatch(field, value);
    return normalized === undefined ? '' : JSON.stringify(normalized);
  }

  function normalizeInventoryOperationItem(item, fallbackId) {
    item = item && typeof item === 'object' ? item : {};
    var itemId = String(item.itemId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (!itemId) itemId = String(fallbackId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    return {
      itemId:itemId,
      name:String(item.name || '').trim().slice(0, 200),
      qty:Math.max(1, Math.min(999, Math.floor(Number(item.qty) || 1))),
      icon:String(item.icon || '📦').slice(0, 20),
      image:(function () {
        var thumb=String(item.imageThumb||''),source=String(item.image||'');
        if(thumb.length<=90000&&/^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(thumb))return thumb;
        if(source.length<=90000&&/^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(source))return source;
        return /^(?:https?:\/\/|\/?(?:images|assets)\/)[^"'<>]*$/i.test(source)?source.slice(0,2000):'';
      })(),
      description:String(item.description || '').slice(0, 4000),
      category:String(item.category || 'other').slice(0, 40),
      effects:String(item.effects || item.effect || '').slice(0, 1000),
      damageFormula:String(item.damageFormula || item.damage || '').slice(0, 40),
      damageType:String(item.damageType || '').slice(0, 80),
      acBonus:Math.max(-99, Math.min(99, Number(item.acBonus) || 0)),
      hpBonus:Math.max(-999, Math.min(999, Number(item.hpBonus) || 0)),
      speedBonus:Math.max(-99, Math.min(99, Number(item.speedBonus) || 0)),
      initiativeBonus:Math.max(-99, Math.min(99, Number(item.initiativeBonus) || 0)),
      statBonuses:{
        str:Math.max(-99,Math.min(99,Number(item.statBonuses&&item.statBonuses.str)||0)),
        dex:Math.max(-99,Math.min(99,Number(item.statBonuses&&item.statBonuses.dex)||0)),
        int:Math.max(-99,Math.min(99,Number(item.statBonuses&&item.statBonuses.int)||0)),
        cha:Math.max(-99,Math.min(99,Number(item.statBonuses&&item.statBonuses.cha)||0)),
        per:Math.max(-99,Math.min(99,Number(item.statBonuses&&item.statBonuses.per)||0)),
        con:Math.max(-99,Math.min(99,Number(item.statBonuses&&item.statBonuses.con)||0))
      },
      attackStat:['str','dex','int','cha','per','con'].indexOf(String(item.attackStat || '')) >= 0 ? String(item.attackStat) : 'str',
      range:String(item.range || '').slice(0, 80),
      weight:Math.max(0, Math.min(9999, Number(item.weight) || 0)),
      slot:String(item.slot || '').slice(0, 40),
      equipped:false
    };
  }

  function normalizeJournalOperationEntry(entry, fallbackId, metadata) {
    entry = entry && typeof entry === 'object' ? entry : {};
    var journalId = String(entry.journalId || fallbackId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    var stamp = Math.max(0, Number(metadata && metadata.updatedAt) || now());
    var image = String(entry.imageThumb || entry.image || '').trim();
    if (!(image.length <= 300000 && /^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(image))) {
      image = String(entry.image || '').trim().slice(0, 2000);
      if (!/^(?:https?:\/\/|\/?(?:images|assets)\/)[^"'<>]*$/i.test(image)) image = '';
    }
    return {
      journalId:journalId,
      questId:String(entry.questId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100),
      title:String(entry.title || '').trim().slice(0, 200),
      text:String(entry.text || '').slice(0, 12000),
      icon:String(entry.icon || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12),
      image:image,
      kind:String(entry.kind || '').slice(0, 40),
      status:['new','active','completed','failed'].indexOf(String(entry.status || '')) >= 0 ? String(entry.status) : '',
      importance:String(entry.importance || '') === 'secondary' ? 'secondary' : entry.kind === 'quest' ? 'main' : '',
      questUpdatedAt:Math.max(0, Number(entry.questUpdatedAt) || 0),
      createdAt:Math.max(0, Number(entry.createdAt) || stamp),
      updatedAt:stamp,
      updatedBy:String(metadata && metadata.updatedBy || entry.updatedBy || '').slice(0, 120),
      playerCanDelete:entry.playerCanDelete === true,
      deletedAt:Math.max(0, Number(entry.deletedAt) || 0)
    };
  }

  function applyJournalDomainOperation(current, operation, metadata) {
    if (!current || typeof current !== 'object') return { ok:false, error:'character-missing' };
    operation=operation||{};
    var journal = Array.isArray(current.journalEntries) ? current.journalEntries.slice() : [];
    if(operation.type==='add'){
      var entry=operation.entry;
      if (journal.some(function (item) { return item && String(item.journalId || '') === String(entry && entry.journalId || ''); })) {
        return { ok:true, duplicate:true, character:current };
      }
      if (journal.length >= 80) return { ok:false, error:'journal-full' };
      journal.push(Object.assign({}, entry));
    }else if(operation.type==='replace'){
      journal=(Array.isArray(operation.entries)?operation.entries:[]).slice(-80).map(function(entry){return entry&&typeof entry==='object'?Object.assign({},entry):entry;});
    }else{
      return {ok:false,error:'journal-operation-invalid'};
    }
    var next = Object.assign({}, current);
    next.journalEntries = journal;
    next.revision = Math.max(Math.max(0, Number(current.revision) || 0) + 1,Math.max(0,Number(metadata&&metadata.revision)||0));
    next.updatedAt = Number(metadata && metadata.updatedAt) || now();
    next.updatedBy = String(metadata && metadata.updatedBy || '');
    next.source = String(metadata && metadata.source || 'journal-operation');
    next.syncOperationId = String(metadata && metadata.operationId || '');
    return { ok:true, duplicate:false, character:next };
  }

  function emit() {
    var snapshot = api.getSnapshot();
    listeners.slice().forEach(function (listener) {
      try { listener(snapshot); } catch (e) { console.error(e); }
    });
    try { w.dispatchEvent(new CustomEvent('zargota-room-state', { detail: snapshot })); } catch (e) {}
  }

  function stopWatchingRoom() {
    if (combatEquipmentReconcileTimer) {
      clearTimeout(combatEquipmentReconcileTimer);
      combatEquipmentReconcileTimer = 0;
    }
    combatEquipmentReconcilePending = false;
    if (roomUnsubscribe) {
      try { roomUnsubscribe(); } catch (e) {}
      roomUnsubscribe = null;
      networkPerformance.roomWatchStops++;
      networkPerformance.activeRoomWatches=Math.max(0,networkPerformance.activeRoomWatches-1);
    }
    if (privateDeliveriesUnsubscribe) {
      try { privateDeliveriesUnsubscribe(); } catch (e) {}
      privateDeliveriesUnsubscribe = null;
    }
    currentPrivateDeliveries = {};
    currentRoom = null;
    characterInboundSession = null;
  }

  function syncSessionRole(room) {
    var session = readSession();
    if (!session || !auth || !auth.currentUser) return;
    if (room && room.masterUid === auth.currentUser.uid) {
      if (session.role !== 'master' || session.uid !== auth.currentUser.uid || session.code !== room.code) {
        session.role = 'master';
        session.uid = auth.currentUser.uid;
        session.code = room.code || session.code;
        delete session.playerCode;
        saveSession(session);
      }
      return;
    }
    var member = room && room.members && room.members[auth.currentUser.uid];
    if (member && member.role === 'player' && (session.role !== 'player' || session.uid !== auth.currentUser.uid || session.code !== room.code)) {
      session.role = 'player';
      session.uid = auth.currentUser.uid;
      session.code = room.code || session.code;
      session.playerCode = member.playerCode || session.playerCode || '';
      saveSession(session);
    }
  }

  function restoreCharacterInboundFromRoom(room) {
    var session = readSession();
    if (!session || session.role !== 'player' || !room || isCharacterEntryUpload(session)) return;
    var member = room.members && room.members[session.uid];
    if (!member || !member.character || member.characterId == null) return;
    if (String(member.characterId) !== String(member.character.id || '')) return;
    enableCharacterInbound(session, { uid:session.uid }, member.character);
  }

  function scheduleMasterCombatEquipmentReconcile(room) {
    var session = readSession();
    var preview = reconcileCombatEquipmentOrder(room);
    if (!room || !room.combat || !Array.isArray(room.combat.order) || !room.combat.order.length || !preview.changed) return;
    if (!session || session.role !== 'master' || !auth || !auth.currentUser || room.masterUid !== auth.currentUser.uid || !tabCanWrite()) return;
    combatEquipmentReconcilePending = true;
    if (combatEquipmentReconcileTimer) clearTimeout(combatEquipmentReconcileTimer);
    combatEquipmentReconcileTimer = setTimeout(function runEquipmentReconcile() {
      combatEquipmentReconcileTimer = 0;
      if (combatEquipmentReconcileBusy) return;
      var latestRoom = currentRoom, latestSession = readSession();
      if (!combatEquipmentReconcilePending || !latestRoom || !latestSession || latestSession.role !== 'master' || !auth || !auth.currentUser || latestRoom.masterUid !== auth.currentUser.uid || !tabCanWrite()) return;
      var latestPreview = reconcileCombatEquipmentOrder(latestRoom);
      combatEquipmentReconcilePending = false;
      if (!latestPreview.changed) return;
      combatEquipmentReconcileBusy = true;
      var combatRef = firebase.ref(db, 'rooms/' + latestSession.code + '/combat');
      firebase.runTransaction(combatRef, function (combat) {
        if (!combat || !Array.isArray(combat.order) || !combat.order.length) return;
        var basis = Object.assign({}, latestRoom, {combat:combat});
        var result = reconcileCombatEquipmentOrder(basis, combat.order);
        if (!result.changed) return;
        var nextCombat = Object.assign({}, combat);
        nextCombat.order = result.order;
        nextCombat.updatedAt = now();
        nextCombat.equipmentSyncedAt = nextCombat.updatedAt;
        return nextCombat;
      }).then(function () {
        combatEquipmentReconcileBusy = false;
        if (combatEquipmentReconcilePending && currentRoom) scheduleMasterCombatEquipmentReconcile(currentRoom);
      }, function (error) {
        combatEquipmentReconcileBusy = false;
        console.warn('Zargota combat equipment reconcile:', error);
        if (combatEquipmentReconcilePending && currentRoom) scheduleMasterCombatEquipmentReconcile(currentRoom);
      });
    }, 120);
  }

  function watchPrivateDeliveries(code) {
    var watchedSession = readSession();
    if (privateDeliveriesUnsubscribe || !code || !firebase || !db || !watchedSession || watchedSession.role !== 'player' || !watchedSession.uid) return;
    privateDeliveriesUnsubscribe = firebase.onValue(
      firebase.ref(db, 'privateDeliveries/' + code + '/' + watchedSession.uid),
      function (snapshot) {
        currentPrivateDeliveries = snapshot.exists() && snapshot.val() || {};
        emit();
      },
      function (error) {
        currentPrivateDeliveries = {};
        console.error('Zargota private delivery listener:', error);
        emit();
      }
    );
  }

  function watchRoom(code) {
    stopWatchingRoom();
    if (!code || !firebase || !db) return;
    watchPrivateDeliveries(code);
    networkPerformance.roomWatchStarts++;networkPerformance.activeRoomWatches++;networkPerformance.maxRoomWatches=Math.max(networkPerformance.maxRoomWatches,networkPerformance.activeRoomWatches);
    roomUnsubscribe = firebase.onValue(firebase.ref(db, 'rooms/' + code), function (snapshot) {
      currentRoom = snapshot.exists() ? snapshot.val() : null;
      var snapshotBytes=jsonBytes(currentRoom),snapshotTime=now();networkPerformance.roomSnapshotBytes=snapshotBytes;networkPerformance.roomSnapshotMaxBytes=Math.max(networkPerformance.roomSnapshotMaxBytes,snapshotBytes);networkPerformance.roomSnapshots.push({time:snapshotTime,bytes:snapshotBytes});trimPerformanceRows(networkPerformance.roomSnapshots,snapshotTime-60000);
      if (!currentRoom) {
        var missingSession=readSession();
        if(missingSession&&missingSession.code===code)saveSession(null);
      }
      syncSessionRole(currentRoom);
      watchPrivateDeliveries(code);
      restoreCharacterInboundFromRoom(currentRoom);
      scheduleMasterCombatEquipmentReconcile(currentRoom);
      emit();
      if (connected) {
        flushCharacterOutbox();
        flushGameplayOutbox();
      }
    }, function (error) {
      console.error('Zargota room listener:', error);
      emit();
    });
  }

  function clearPresenceDisconnectHandles() {
    var handles = presenceDisconnectHandles.slice();
    presenceDisconnectHandles = [];
    return Promise.all(handles.map(function (handle) {
      try {
        return handle && typeof handle.cancel === 'function'
          ? Promise.resolve(handle.cancel()).catch(function () {})
          : Promise.resolve();
      } catch (error) {
        return Promise.resolve();
      }
    }));
  }

  function setPresence(session) {
    if (!session || !auth || !auth.currentUser || !firebase || !db) return Promise.resolve();
    if (!tabCanWrite()) return clearPresenceDisconnectHandles();
    var uid = auth.currentUser.uid;
    return clearPresenceDisconnectHandles().then(function () {
      if (!tabCanWrite()) return;
      if (session.role === 'master') {
        var masterMemberRef=firebase.ref(db,'rooms/'+session.code+'/members/'+uid);
        var masterRoomRef=roomRef(session.code);
        return Promise.all([
          firebase.update(masterMemberRef,{online:true,lastSeen:firebase.serverTimestamp()}),
          firebase.update(masterRoomRef,{masterOnline:true,masterLastSeen:firebase.serverTimestamp()})
        ]).then(function(){
          if (!tabCanWrite()) return;
          var memberDisconnect=firebase.onDisconnect(masterMemberRef);
          var roomDisconnect=firebase.onDisconnect(masterRoomRef);
          presenceDisconnectHandles.push(memberDisconnect,roomDisconnect);
          return Promise.all([
            memberDisconnect.update({online:false,lastSeen:firebase.serverTimestamp()}),
            roomDisconnect.update({masterOnline:false,masterLastSeen:firebase.serverTimestamp()})
          ]);
        });
      }
      var target = session.role === 'pending' && session.playerCode
        ? 'rooms/' + session.code + '/pending/' + session.playerCode
        : 'rooms/' + session.code + '/members/' + uid;
      var targetRef = firebase.ref(db, target);
      var values = { online: true, lastSeen: firebase.serverTimestamp() };
      return firebase.update(targetRef, values).then(function () {
        if (!tabCanWrite()) return;
        var targetDisconnect=firebase.onDisconnect(targetRef);
        presenceDisconnectHandles.push(targetDisconnect);
        return targetDisconnect.update({ online: false, lastSeen: firebase.serverTimestamp() });
      });
    }).catch(function () {});
  }

  function ensureReady() {
    return ready.then(function () {
      if (initError) throw initError;
      if (!auth || !auth.currentUser) throw roomError('Не удалось получить сетевой ID.', 'auth-missing');
      return auth.currentUser;
    });
  }

  function roomRef(code) {
    return firebase.ref(db, 'rooms/' + code);
  }

  function privateDeliveriesRoomRef(code) {
    return firebase.ref(db, 'privateDeliveries/' + code);
  }

  function readRoom(code) {
    return firebase.get(roomRef(code)).then(function (snapshot) {
      return snapshot.exists() ? snapshot.val() : null;
    });
  }

  function refreshRoom(code) {
    return readRoom(code).then(function (room) {
      currentRoom = room;
      syncSessionRole(room);
      emit();
      return room;
    });
  }

  function uniqueRoomCode() {
    var attempts = 0;
    function next() {
      attempts += 1;
      if (attempts > 50) throw roomError('Не удалось создать уникальный код комнаты.', 'code-failed');
      var code = generatedCode(5, {});
      return firebase.get(roomRef(code)).then(function (snapshot) {
        return snapshot.exists() ? next() : code;
      });
    }
    return next();
  }

  var compactSceneImageCache = Object.create(null);
  function compactSceneImageKey(source) {
    return String(source.length)+'|'+source.slice(0,72)+'|'+source.slice(-72);
  }
  function compactSceneTokenImage(source,targetChars) {
    source=String(source||'');
    targetChars=Math.max(10000,Math.min(28000,Number(targetChars)||28000));
    if(!/^data:image\//i.test(source)||source.length<=targetChars||typeof Image==='undefined'||typeof document==='undefined')return Promise.resolve(source);
    var key=targetChars+'|'+compactSceneImageKey(source);if(compactSceneImageCache[key])return Promise.resolve(compactSceneImageCache[key]);
    return new Promise(function(resolve){
      var settled=false;
      function finish(value){
        if(settled)return;
        settled=true;
        clearTimeout(timeout);
        resolve(value);
      }
      // A corrupt/unsupported data URL must never block publishing the whole
      // scene (and therefore the transition to combat) indefinitely.
      var timeout=setTimeout(function(){finish(source);},2500);
      var image=new Image();
      image.onload=function(){
        try{
          var maxSide=192,scale=Math.min(1,maxSide/image.naturalWidth,maxSide/image.naturalHeight),canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
          canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
          var quality=.72,data=canvas.toDataURL('image/webp',quality);
          for(var attempt=0;data.length>targetChars&&attempt<7;attempt++){
            var shrink=Math.max(.62,Math.sqrt(targetChars/data.length)*.94),small=document.createElement('canvas');
            small.width=Math.max(1,Math.round(canvas.width*shrink));small.height=Math.max(1,Math.round(canvas.height*shrink));
            small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);canvas=small;quality=Math.max(.46,quality-.055);data=canvas.toDataURL('image/webp',quality);
          }
          compactSceneImageCache[key]=data;finish(data);
        }catch(error){finish(source);}
      };
      image.onerror=function(){finish(source);};image.src=source;
    });
  }
  function prepareSceneMedia(scene) {
    scene=scene||{};var copy=Object.assign({},scene),tokens=Array.isArray(scene.tokens)?scene.tokens:[];
    var layerChars=(Array.isArray(scene.layers)?scene.layers:[]).reduce(function(sum,layer){return sum+(/^data:image\//i.test(String(layer&&layer.image||''))?String(layer.image).length:0);},0);
    var imageCount=tokens.filter(function(token){return /^data:image\//i.test(String(token&&token.image||''));}).length;
    var tokenBudget=Math.max(10000,Math.min(28000,Math.floor(Math.max(600000,3200000-layerChars)/Math.max(1,imageCount))));
    return Promise.all(tokens.map(function(token){var next=Object.assign({},token);return compactSceneTokenImage(next.image,tokenBudget).then(function(image){next.image=image;return next;});})).then(function(prepared){copy.tokens=prepared;return copy;});
  }

  // Санитайзер сцены — общий для одиночной сцены и зон
  function sanitizeScene(scene) {
    scene = scene || {};
    var layers = (Array.isArray(scene.layers) ? scene.layers : []).slice(0, 4).map(function (layer, index) {
      return {
        id: String(layer.id || ('layer-' + index)).slice(0, 80),
        name: String(layer.name || ('Слой ' + (index + 1))).slice(0, 80),
        image: String(layer.image || ''),
        visible: layer.visible !== false,
        opacity: Math.max(0, Math.min(1, Number(layer.opacity == null ? 1 : layer.opacity))),
        fit: ['cover','contain','stretch','custom'].indexOf(layer.fit) >= 0 ? layer.fit : 'cover',
        scale: Math.max(0.5, Math.min(3, Number(layer.scale) || 1)),
        x: Math.max(-100, Math.min(100, Number(layer.x) || 0)),
        y: Math.max(-100, Math.min(100, Number(layer.y) || 0)),
        brightness: Math.max(0.25, Math.min(2, Number(layer.brightness) || 1)),
        contrast: Math.max(.5, Math.min(2, layer.contrast != null && isFinite(Number(layer.contrast)) ? Number(layer.contrast) : 1)),
        saturation: Math.max(0, Math.min(2, Number(layer.saturation == null ? 1 : layer.saturation))),
        darken: Math.max(0, Math.min(.85, layer.darken != null && isFinite(Number(layer.darken)) ? Number(layer.darken) : 0)),
        locked: !!layer.locked
      };
    }).filter(function (layer) { return !!layer.image; });
    if (!layers.length && scene.background) {
      layers.push({ id:'legacy-background', name:'Фон', image:String(scene.background), visible:true, opacity:1, fit:'cover', scale:1, x:0, y:0, brightness:1, contrast:1, saturation:1, darken:0, locked:false });
    }
    // GM map notes are local scene-authoring data. They must never enter the
    // shared room payload, even though the player renderer also hides them.
    var tokens = (Array.isArray(scene.tokens) ? scene.tokens : []).filter(function(token){ return token && token.type !== 'note'; }).slice(0, 60).map(function (token, index) {
      function safeList(value, limit) {
        if (!Array.isArray(value)) return [];
        try { return JSON.parse(JSON.stringify(value.slice(0, limit || 24))); } catch (e) { return []; }
      }
      return {
        id: String(token.id || ('token-' + index)).slice(0, 100),
        type: (['hero','custom','spawn','portal','text','object','note'].indexOf(token.type) >= 0 ? token.type : 'custom'),
        disposition: (token.type === 'hero' ? 'hero' : (['ally','enemy','neutral','npc'].indexOf(token.disposition) >= 0 ? token.disposition : 'neutral')),
        color: String(token.color || '#f0d896').slice(0, 20),
        hidden: token.type === 'hero' ? false : (token.type === 'note' ? true : !!token.hidden),
        locked: !!token.locked,
        rotation: Math.max(0, Math.min(359, Number(token.rotation) || 0)),
        hp: token.hp == null ? null : Math.max(0, Number(token.hp) || 0),
        hpMax: token.hpMax == null ? null : Math.max(0, Number(token.hpMax) || 0),
        tempHp: Math.min(Math.floor(Math.max(0, Number(token.hpMax) || 0) * 0.5), Math.max(0, Number(token.tempHp) || 0)),
        level: Math.max(1, Math.min(99, Number(token.level) || 1)),
        ac: Math.max(0, Math.min(99, Number(token.ac) || 10)),
        initiative: Math.max(-20, Math.min(20, Number(token.initiative) || 0)),
        speed: Math.max(0, Math.min(80, Number(token.speed) || 7)),
        sourceRef: token.sourceRef && ['npc','beast'].indexOf(token.sourceRef.type) >= 0 ? {
          type:String(token.sourceRef.type), id:String(token.sourceRef.id || '').slice(0, 120),
          name:String(token.sourceRef.name || '').slice(0, 80), revision:Number(token.sourceRef.revision) || 0
        } : null,
        stats: token.stats && typeof token.stats === 'object' ? token.stats : {},
        mastery: safeList(token.mastery, 40),
        weaponProfiles: safeList(token.weaponProfiles, 12),
        inventoryItems: sessionInventoryItems(token.inventoryItems, 40),
        equipmentBonuses: token.equipmentBonuses && typeof token.equipmentBonuses === 'object' ? JSON.parse(JSON.stringify(token.equipmentBonuses)) : {},
        resistances: safeList(token.resistances, 24),
        vulnerabilities: safeList(token.vulnerabilities, 24),
        immunities: safeList(token.immunities, 24),
        statuses: safeList(token.statuses, 23),
        statusEffects: safeList(token.statusEffects, 40),
        opacity: Math.max(0.15, Math.min(1, Number(token.opacity == null ? 1 : token.opacity))),
        memberUid: String(token.memberUid || '').slice(0, 128),
        name: String(token.name || 'Жетон').slice(0, 80),
        image: (token.type === 'custom' || token.type === 'object') ? String(token.image || '') : '',
        x: Math.max(0, Math.min(100, Number(token.x == null ? 50 : token.x))),
        y: Math.max(0, Math.min(100, Number(token.y == null ? 50 : token.y))),
        size: Math.max(24, Math.min(240, Number(token.size) || 64)),
        visible: token.visible !== false,
        snap: token.snap !== false,
        z: Math.max(0, Math.min(99, Number(token.z) || index + 1)),
        light: token.light && typeof token.light === 'object' ? {
          enabled: !!token.light.enabled,
          type: String(token.light.type || 'campfire').slice(0, 20),
          radius: Math.max(20, Math.min(1000, Number(token.light.radius) || 120)),
          color: String(token.light.color || '#e8922a').slice(0, 20),
          intensity: Math.max(0, Math.min(1, Number(token.light.intensity) || 0.7)),
          flicker: !!token.light.flicker
        } : null
      };
    });
    var regions = (Array.isArray(scene.regions) ? scene.regions : []).slice(0, 60).map(function(region,index){
      return {id:String(region.id||('region-'+index)).slice(0,100),name:String(region.name||'Зона').slice(0,80),kind:region.kind==='place'?'place':'fog',shape:['polygon','rect','circle'].indexOf(region.shape)>=0?region.shape:'polygon',tooltip:String(region.tooltip||'').slice(0,180),opacity:Math.max(.08,Math.min(.95,Number(region.opacity==null ? .76 : region.opacity))),visible:region.visible!==false,points:(Array.isArray(region.points)?region.points:[]).slice(0,32).map(function(point){return{x:Math.max(0,Math.min(100,Number(point.x)||0)),y:Math.max(0,Math.min(100,Number(point.y)||0))};})};
    }).filter(function(region){return region.points.length>=3;});
    var fogCloudPresets={soft:true,storm:true,serpent:true,dense:true,wisps:true,vortex:true};
    var fogClouds=(Array.isArray(scene.fogClouds)?scene.fogClouds:[]).slice(0,40).map(function(cloud,index){
      cloud=cloud&&typeof cloud==='object'?cloud:{};var preset=fogCloudPresets[String(cloud.preset||'')]?String(cloud.preset):'soft';
      return{id:String(cloud.id||('fog-cloud-'+index)).slice(0,100),preset:preset,x:Math.max(0,Math.min(100,Number(cloud.x==null?50:cloud.x))),y:Math.max(0,Math.min(100,Number(cloud.y==null?50:cloud.y))),size:Math.max(8,Math.min(55,Number(cloud.size)||24)),rotation:Math.max(-180,Math.min(180,Number(cloud.rotation)||0)),opacity:Math.max(.25,Math.min(1,Number(cloud.opacity==null ? .82 : cloud.opacity))),visible:cloud.visible!==false};
    });
    var view=scene.view||{};
    var statusVisibility={};
    Object.keys(view.statusVisibility||{}).slice(0,40).forEach(function(key){
      if(/^[a-z0-9_-]{1,40}$/.test(key))statusVisibility[key]=view.statusVisibility[key]!==false;
    });
    var mediaSize = layers.reduce(function (sum, layer) { return sum + (/^data:image\//i.test(String(layer.image)) ? layer.image.length : 0); }, 0) +
      tokens.reduce(function (sum, token) { return sum + (/^data:image\//i.test(String(token.image)) ? token.image.length : 0); }, 0);
    if (mediaSize > 3400000) throw roomError('Изображения сцены слишком большие. Удалите слой или выберите более лёгкие изображения.', 'scene-too-large');
    return {
      layers: layers,
      tokens: tokens,
      regions: regions,
      fogClouds: fogClouds,
      view:{fog:view.fog!==false,visionMode:view.visionMode==='individual'?'individual':'party',rememberExplored:view.rememberExplored!==false,cinematic:!!view.cinematic,showOtherRequests:!!view.showOtherRequests,allowPlayerInspectAllies:view.allowPlayerInspectAllies!==false,showPublicStatuses:view.showPublicStatuses!==false,showPublicInjuries:!!view.showPublicInjuries,worldClockWidget:['always','brief','hidden'].indexOf(view.worldClockWidget)>=0?view.worldClockWidget:'always',statusVisibility:statusVisibility,minZoom:Math.max(.4,Math.min(2,Number(view.minZoom)||.6)),maxZoom:Math.max(.6,Math.min(3,Number(view.maxZoom)||2.2)),panLimit:Math.max(10,Math.min(100,Number(view.panLimit)||45))},
      grid: scene.grid !== false,
      gridSize: Math.max(24, Math.min(160, Number(scene.gridSize) || 64)),
      boardWidth: Math.max(8, Math.min(80, Number(scene.boardWidth) || 32)),
      boardHeight: Math.max(8, Math.min(80, Number(scene.boardHeight) || 20)),
      gridAboveTokens: !!scene.gridAboveTokens,
      gridColor: /^#[0-9a-f]{6}$/i.test(String(scene.gridColor || '')) ? String(scene.gridColor) : '#cab270',
      gridOpacity: Math.max(.02, Math.min(.8, scene.gridOpacity != null && isFinite(Number(scene.gridOpacity)) ? Number(scene.gridOpacity) : .1)),
      gridThickness: Math.max(.5, Math.min(4, scene.gridThickness != null && isFinite(Number(scene.gridThickness)) ? Number(scene.gridThickness) : 1)),
      gridContrast: Math.max(.5, Math.min(2, scene.gridContrast != null && isFinite(Number(scene.gridContrast)) ? Number(scene.gridContrast) : 1)),
      gridSaturation: Math.max(0, Math.min(2, scene.gridSaturation != null && isFinite(Number(scene.gridSaturation)) ? Number(scene.gridSaturation) : 1)),
      snap: scene.snap !== false,
      gridOx: Math.max(0, Math.min(160, Number(scene.gridOx) || 0)),
      gridOy: Math.max(0, Math.min(160, Number(scene.gridOy) || 0)),
      x: Math.max(-2000, Math.min(2000, Number(scene.x) || 0)),
      y: Math.max(-2000, Math.min(2000, Number(scene.y) || 0)),
      zoom: Math.max(0.5, Math.min(2.5, Number(scene.zoom) || 1)),
      mode: (['normal','nested'].indexOf(scene.mode) >= 0 ? scene.mode : 'normal')
    };
  }

  // A published scene may intentionally be blank or token-only. Requiring a
  // background layer here made the UI report "published" while startGame()
  // rejected the exact payload that publishScene() had just written. Realtime
  // Database also omits empty arrays, so revision + publishedAt are the stable
  // publication markers for a completely blank scene.
  function hasPublishedScene(scene) {
    return !!scene && (
      Array.isArray(scene.layers) ||
      Array.isArray(scene.tokens) ||
      (Number(scene.revision) > 0 && scene.publishedAt != null)
    );
  }

  function isManualCheckActionKind(kind) {
    return ['combat-intent','custom','inspect','interact','take','search','speak','attack'].indexOf(String(kind||'')) >= 0;
  }

  var api = {
    firebaseConfig: function () { return Object.assign({},FIREBASE_CONFIG); },
    characterCloudTransport: function () {
      return ensureReady().then(function (user) { return {user:user,db:db,firebase:firebase}; });
    },
    mode: 'firebase',
    maxPlayers: MAX_PLAYERS,

    createRoom: function () {
      if (createRoomPromise) return createRoomPromise;
      createRoomPromise = ensureReady().then(function (user) {
        var saved=readSession();
        if(!saved)return null;
        return readRoom(saved.code).then(function(existing){
          stopWatchingRoom();
          saveSession(null);
          currentRoom=null;
          emit();
          if(!existing)return null;
          if(saved.role==='master'&&existing.masterUid===user.uid){
            return firebase.remove(privateDeliveriesRoomRef(saved.code)).catch(function(){return null;}).then(function(){
              return firebase.remove(roomRef(saved.code)).then(function(){return null;});
            });
          }
          var cleanup={};
          if(existing.members&&existing.members[user.uid])cleanup['members/'+user.uid]=null;
          if(saved.playerCode&&existing.pending&&existing.pending[saved.playerCode])cleanup['pending/'+saved.playerCode]=null;
          Object.keys(existing.slots||{}).forEach(function(slot){if(existing.slots[slot]&&existing.slots[slot].uid===user.uid)cleanup['slots/'+slot]=null;});
          return Object.keys(cleanup).length?firebase.update(roomRef(saved.code),cleanup).then(function(){return null;}):null;
        });
      }).then(function(){
        return ensureReady().then(function (user) {
        return uniqueRoomCode().then(function (code) {
          var room = {
            code: code,
            phase: 'pairing',
            maxPlayers: MAX_PLAYERS,
            masterUid: user.uid,
            masterOnline: true,
            masterLastSeen: now(),
            createdAt: now(),
            updatedAt: now(),
            worldClock: {
              calendarId: 'zargota-lvk',
              displayMode: 'phase',
              widgetMode: 'always',
              totalMinutes: 0,
              day: 1,
              minuteOfDay: 0,
              revision: 0,
              appliedOperationIds: {}
            },
            members: {},
            pending: {},
            slots: {}
          };
          room.members[user.uid] = {
            uid: user.uid,
            role: 'master',
            name: 'Гейм-мастер',
            online: true,
            joinedAt: now(),
            lastSeen: now()
          };
          return firebase.set(roomRef(code), room).then(function () {
            var session = { code: code, role: 'master', uid: user.uid };
            saveSession(session);
            currentRoom = room;
            watchRoom(code);
            setPresence(session);
            emit();
            return api.getSnapshot();
          });
        });
        });
      }).catch(function (error) {
        if (error && (error.code==='active-room'||error.code&&String(error.code).indexOf('room-')===0)) throw error;
        throw friendlyFirebaseError(error);
      }).then(function(result){createRoomPromise=null;return result;},function(error){createRoomPromise=null;throw error;});
      return createRoomPromise;
    },

    prepareJoin: function (rawCode) {
      var code = normalizeRoomCode(rawCode);
      return ensureReady().then(function (user) {
        return readRoom(code).then(function (room) {
          if (!room) throw roomError('Комната с таким кодом не найдена.', 'room-not-found');
          if (room.masterUid === user.uid) {
            var masterSession = { code:code, role:'master', uid:user.uid };
            saveSession(masterSession);
            currentRoom = room;
            watchRoom(code);
            setPresence(masterSession);
            return api.getSnapshot();
          }
          var existing = room.members && room.members[user.uid];
          if (existing && existing.role === 'player') {
            var existingSession = { code: code, role: 'player', uid: user.uid, playerCode: existing.playerCode || '' };
            saveSession(existingSession);
            currentRoom = room;
            watchRoom(code);
            setPresence(existingSession);
            return api.getSnapshot();
          }
          if (['pairing','character-select'].indexOf(String(room.phase || '')) < 0) {
            throw roomError('Приключение уже началось. Переподключиться может только ранее подтверждённый игрок.', 'room-started');
          }
          var ownPendingCode = '';
          Object.keys(room.pending || {}).some(function (key) {
            if (room.pending[key] && room.pending[key].uid === user.uid) { ownPendingCode = key; return true; }
            return false;
          });
          if (!ownPendingCode) {
            if (membersOf(room, 'player').length + pendingOf(room).length >= MAX_PLAYERS) {
              throw roomError('Все пять мест уже заняты или ожидают подтверждения.', 'room-full');
            }
            ownPendingCode = generatedCode(4, room.pending || {});
          }
          var pending = {
            uid: user.uid,
            playerCode: ownPendingCode,
            online: true,
            createdAt: now(),
            lastSeen: now()
          };
          return firebase.set(firebase.ref(db, 'rooms/' + code + '/pending/' + ownPendingCode), pending).then(function () {
            var session = { code: code, role: 'pending', uid: user.uid, playerCode: ownPendingCode };
            saveSession(session);
            currentRoom = room;
            if (!currentRoom.pending) currentRoom.pending = {};
            currentRoom.pending[ownPendingCode] = pending;
            watchRoom(code);
            setPresence(session);
            emit();
            return api.getSnapshot();
          });
        });
      }).catch(function (error) {
        if (error && ['room-not-found','room-started','room-full'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    approvePlayer: function (rawPlayerCode, slotIndex) {
      var playerCode = normalizePlayerCode(rawPlayerCode);
      return ensureReady().then(function (user) {
        var session = readSession();
        var code = session && session.code || currentRoom && currentRoom.code;
        if (!code) throw roomError('Активная комната не найдена.', 'room-not-found');
        return readRoom(code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          session = { code: room.code || code, role: 'master', uid: user.uid };
          saveSession(session);
          var pending = room.pending && room.pending[playerCode];
          if (!pending) throw roomError('Игрок с таким кодом пока не подключался.', 'player-not-found');
          if (pending.uid === room.masterUid || room.members && room.members[pending.uid] && room.members[pending.uid].role === 'master') {
            throw roomError('Мастерская вкладка не может занимать место игрока. Откройте игрока в другом браузере или профиле.', 'identity-conflict');
          }
          var slot = Math.max(0, Math.min(MAX_PLAYERS - 1, Number(slotIndex) || 0));
          if (room.slots && room.slots[slot] && room.slots[slot].uid !== pending.uid) {
            throw roomError('Эта ячейка уже занята.', 'slot-busy');
          }
          var updates = {};
          Object.keys(room.slots || {}).forEach(function (key) {
            if (room.slots[key] && room.slots[key].uid === pending.uid) updates['slots/' + key] = null;
          });
          updates['members/' + pending.uid] = {
            uid: pending.uid,
            role: 'player',
            name: 'Игрок',
            playerCode: playerCode,
            approved: true,
            online: true,
            joinedAt: pending.createdAt || now(),
            lastSeen: now()
          };
          updates['slots/' + slot] = { uid: pending.uid, playerCode: playerCode };
          updates['pending/' + playerCode] = null;
          updates.updatedAt = now();
          return firebase.update(roomRef(session.code), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','player-not-found','slot-busy','identity-conflict'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    releasePlayer: function (memberUid) {
      memberUid = String(memberUid || '');
      if (!memberUid) return Promise.reject(roomError('Игрок для освобождения не найден.', 'player-not-found'));
      return ensureReady().then(function (user) {
        var session = readSession();
        var code = session && session.code || currentRoom && currentRoom.code;
        if (!code) throw roomError('Активная комната не найдена.', 'room-not-found');
        return readRoom(code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Освобождать места может только мастер комнаты.', 'master-only');
          if (memberUid === room.masterUid) throw roomError('Место гейм-мастера нельзя освободить.', 'master-release-forbidden');
          if (['pairing','character-select'].indexOf(String(room.phase || '')) < 0) {
            throw roomError('Во время игры место сохраняется для безопасного переподключения игрока.', 'wrong-phase');
          }
          var member = room.members && room.members[memberUid];
          var occupiedSlots = Object.keys(room.slots || {}).filter(function (slot) {
            return room.slots[slot] && String(room.slots[slot].uid || '') === memberUid;
          });
          if (!member && !occupiedSlots.length) throw roomError('Игрок уже не занимает место.', 'player-not-found');
          if (member && member.role !== 'player') throw roomError('Это место нельзя освободить.', 'player-not-found');
          var lastSeen = Math.max(0, Number(member && member.lastSeen) || 0);
          if (member && member.online !== false && (!lastSeen || now() - lastSeen < 120000)) {
            throw roomError('Игрок ещё online. Освобождение доступно после отключения или двух минут без presence.', 'player-online');
          }
          var updates = {};
          if (member) {
            updates['releasedMembers/' + memberUid] = Object.assign({}, member, {
              releasedAt:now(),
              releasedBy:user.uid,
              releaseReason:'master-free-slot'
            });
            updates['members/' + memberUid] = null;
          }
          occupiedSlots.forEach(function (slot) { updates['slots/' + slot] = null; });
          Object.keys(room.pending || {}).forEach(function (playerCode) {
            if (room.pending[playerCode] && String(room.pending[playerCode].uid || '') === memberUid) updates['pending/' + playerCode] = null;
          });
          updates.updatedAt = now();
          return firebase.update(roomRef(code), updates).then(function () {
            return refreshRoom(code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','master-release-forbidden','room-not-found','player-not-found','player-online','wrong-phase'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    startCharacterSelection: function (options) {
      var testMode = options === true || !!(options && options.testMode);
      return ensureReady().then(function (user) {
        var session = readSession();
        var code = session && session.code || currentRoom && currentRoom.code;
        if (!code) throw roomError('Активная комната не найдена.', 'room-not-found');
        return readRoom(code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          session = { code: room.code || code, role: 'master', uid: user.uid };
          saveSession(session);
          if (!testMode && !membersOf(room, 'player').length) throw roomError('Подтвердите хотя бы одного игрока.', 'no-players');
          return firebase.update(roomRef(session.code), {
            testMode: testMode,
            phase: 'character-select',
            updatedAt: now()
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','no-players'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    attachCharacter: function (character) {
      if (!character || character.id == null) return Promise.reject(roomError('Персонаж не выбран.', 'character-required'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) return api.getSnapshot();
        beginCharacterEntryUpload(session,user,character);
        setCharacterSync('sending', character, 'local→room', 'entry');
        appendSyncEvent(character, 'local→room', 'entry', 'sending');
        emit();
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var member = room.members && room.members[user.uid];
          if (!member) throw roomError('Мастер ещё не подтвердил подключение.', 'not-approved');
          var characterKey = campaignKeyFor(character);
          var heroTaken = Object.keys(room.members || {}).some(function(uid) {
            if (String(uid) === String(user.uid)) return false;
            var other = room.members[uid];
            if (!other || other.characterId == null) return false;
            var otherKey = other.campaignKey || other.character && campaignKeyFor(other.character);
            return characterKey
              ? String(otherKey || '') === String(characterKey)
              : String(other.characterId || '') === String(character.id);
          });
          if (heroTaken) throw roomError('Этот герой уже выбран другим игроком.', 'hero-taken');
          var entrySnapshot = nextCharacterSnapshot(character, member, user, 'entry');
          var customHeroApproval = characterKey ? null : {
            status:'pending',
            requestedAt:now(),
            requestedBy:user.uid,
            characterId:String(character.id),
            characterName:String(character.name || 'Личный герой').slice(0, 200)
          };
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), {
            characterId: String(character.id),character:entrySnapshot,campaignKey:characterKey,gmReady:false,
            customHeroApproval:customHeroApproval,
            name:character.name||member.name,lastSeen:firebase.serverTimestamp(),online:true
          }).then(function () {
            enableCharacterInbound(session, user, entrySnapshot);
            clearCharacterOutbox(session, character.id);
            clearLocalUnsynced(character.id);
            setCharacterSync('synced', entrySnapshot, 'local→room', 'entry');
            appendSyncEvent(entrySnapshot, 'local→room', 'entry', 'ack');
            return refreshRoom(session.code).then(function () { characterEntryUpload=null; return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        characterEntryUpload=null;
        setCharacterSync(connected ? 'conflict' : 'offline', character, 'local→room', 'entry', error);
        appendSyncEvent(character, 'local→room', 'entry', 'error', error);
        emit();
        if (error && ['room-not-found','not-approved','hero-taken'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveCustomHeroProposal: function (memberUid, accepted) {
      memberUid=String(memberUid||'').slice(0,128);accepted=accepted===true;
      if(!memberUid)return Promise.reject(roomError('Игрок не выбран.','member-required'));
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session||session.role!=='master')throw roomError('Решение принимает только мастер комнаты.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[memberUid],proposal=member&&member.customHeroApproval;
          if(!member||member.role!=='player'||!proposal||proposal.status!=='pending')throw roomError('Заявка героя уже обработана.','proposal-missing');
          var stamp=now(),updates={};
          updates['members/'+memberUid+'/customHeroApproval/status']=accepted?'approved':'rejected';
          updates['members/'+memberUid+'/customHeroApproval/resolvedAt']=stamp;
          updates['members/'+memberUid+'/customHeroApproval/resolvedBy']=user.uid;
          if(!accepted){
            updates['members/'+memberUid+'/characterId']=null;
            updates['members/'+memberUid+'/character']=null;
            updates['members/'+memberUid+'/campaignKey']=null;
          }
          updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){
            return refreshRoom(session.code).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&['member-required','master-only','room-not-found','proposal-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    syncCharacter: function (character, options) {
      options = options || {};
      if (!character || character.id == null) return Promise.resolve(api.getSnapshot());
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || !firebase || !db) return api.getSnapshot();
        var member = currentRoom && currentRoom.members && currentRoom.members[user.uid];
        if (!member || String(member.characterId || '') !== String(character.id)) return api.getSnapshot();
        if (!canApplyIncomingCharacter(session, member.character, { allowQueued:true })) return api.getSnapshot();
        var syncReason = options.reason || 'edit';
        var liveSnapshot = nextCharacterSnapshot(character, member, user, syncReason, !!options.prepared);
        setCharacterSync('sending', liveSnapshot, 'local→room', syncReason);
        appendSyncEvent(liveSnapshot, 'local→room', syncReason, 'sending');
        emit();
        var memberUpdates = {
          name:character.name || member.name,
          lastSeen:firebase.serverTimestamp()
        };
        var scopedFields = Array.isArray(options.changedFields) ? options.changedFields.filter(function (field) {
          return field === 'inventoryItems' || field === 'equipItems';
        }) : [];
        var store = syncOutbox();
        var itemOperations = Array.isArray(options.inventoryOperations) ? options.inventoryOperations : null;
        var journalOperation = /^journal-/.test(String(syncReason));
        var roomWrite;
        if (journalOperation) {
          var journalOperationId = String(options.outboxEntry && options.outboxEntry.operationId || liveSnapshot.syncOperationId || '');
          var journalBaseSignature = String(options.outboxEntry && options.outboxEntry.baseFieldSignatures && options.outboxEntry.baseFieldSignatures.journalEntries || '');
          var journalConflict = null;
          var journalCharacterRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid + '/character');
          roomWrite = firebase.runTransaction(journalCharacterRef, function (current) {
            if (!current || typeof current !== 'object') return;
            journalConflict = null;
            if (journalBaseSignature && store && store.fieldSignature(current.journalEntries) !== journalBaseSignature) {
              journalConflict = JSON.parse(JSON.stringify(current));
              return;
            }
            var applied=applyJournalDomainOperation(current,{type:'replace',entries:liveSnapshot.journalEntries},{
              revision:liveSnapshot.revision,updatedAt:now(),updatedBy:user.uid,source:syncReason,operationId:journalOperationId
            });
            if(applied.ok)applied.character.appliedDeliveryIds=mergeAppliedDeliveryIds(current.appliedDeliveryIds,liveSnapshot.appliedDeliveryIds);
            return applied.ok?applied.character:undefined;
          }).then(function (result) {
            if (!result || !result.committed) {
              if (journalConflict) {
                var archived = !store || !store.recordConflict || store.recordConflict(options.outboxEntry, journalConflict);
                setCharacterSync('conflict', character, 'local→room', syncReason, 'Journal changed in room while local edits were queued');
                appendSyncEvent(character, 'local→room', syncReason, 'conflict', 'Journal changed in room while local edits were queued');
                if (!archived) appendSyncEvent(character, 'local→room', syncReason, 'conflict-archive-error', 'Both journal versions remain in room and outbox');
                emit();
                return { journalConflict:true };
              }
              throw roomError('Журнал героя недоступен. Повторите попытку.', 'journal-operation-failed');
            }
            liveSnapshot = result.snapshot && result.snapshot.val ? result.snapshot.val() : liveSnapshot;
            return { journalConflict:false };
          });
        } else if (itemOperations && store && store.applyInventoryOperations) {
          var operationConflict = null;
          var operationConflictField = '';
          var operationConflictItemId = '';
          var operationFailure = '';
          var operationId = String(options.outboxEntry && options.outboxEntry.operationId || liveSnapshot.syncOperationId || '');
          var characterRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid + '/character');
          roomWrite = firebase.runTransaction(characterRef, function (current) {
            operationConflict = null;
            operationConflictField = '';
            operationConflictItemId = '';
            operationFailure = '';
            var applied = store.applyInventoryOperations(current, itemOperations, {
              revision:liveSnapshot.revision,
              updatedAt:now(),
              updatedBy:user.uid,
              source:syncReason,
              operationId:operationId
            });
            if (!applied.ok) {
              operationFailure = applied.error || 'inventory-operation-conflict';
              if (applied.conflict) {
                operationConflict = JSON.parse(JSON.stringify(current || {}));
                operationConflictField = applied.field;
                operationConflictItemId = applied.itemId;
              }
              return;
            }
            applied.character = applyEquipmentDerivedSnapshot(applied.character, liveSnapshot);
            applied.character.appliedDeliveryIds=mergeAppliedDeliveryIds(current&&current.appliedDeliveryIds,liveSnapshot.appliedDeliveryIds);
            return applied.character;
          }).then(function (result) {
            if (!result || !result.committed) {
              if (operationConflict) {
                var conflictArchived = !store.recordConflict || store.recordConflict(options.outboxEntry, operationConflict);
                var conflictMessage = 'Inventory item changed in room: ' + String(operationConflictItemId || 'unknown') + ' (' + String(operationConflictField || 'inventory') + ')';
                setCharacterSync('conflict', character, 'local→room', syncReason, conflictMessage);
                appendSyncEvent(character, 'local→room', syncReason, 'conflict', conflictMessage);
                if (!conflictArchived) appendSyncEvent(character, 'local→room', syncReason, 'conflict-archive-error', 'Both versions remain in room and outbox');
                emit();
                return { inventoryConflict:true };
              }
              throw roomError('Не удалось применить операцию инвентаря: ' + operationFailure, 'inventory-operation-failed');
            }
            liveSnapshot = result.snapshot && result.snapshot.val ? result.snapshot.val() : liveSnapshot;
            return { inventoryConflict:false };
          });
        } else if (scopedFields.length) {
          var scopedCharacterRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid + '/character');
          roomWrite=firebase.runTransaction(scopedCharacterRef, function (current) {
            if (!current || typeof current !== 'object') return;
            var next = Object.assign({}, current);
            scopedFields.forEach(function (field) {
              next[field] = liveSnapshot[field] == null ? [] : liveSnapshot[field];
            });
            next = applyEquipmentDerivedSnapshot(next, liveSnapshot);
            next.revision = liveSnapshot.revision;
            next.updatedAt = now();
            next.updatedBy = liveSnapshot.updatedBy;
            next.source = liveSnapshot.source;
            next.syncOperationId = liveSnapshot.syncOperationId || '';
            return next;
          }).then(function (result) {
            if (!result || !result.committed) throw roomError('Лист героя недоступен для пересчёта снаряжения.', 'inventory-character-missing');
            liveSnapshot = result.snapshot && result.snapshot.val ? result.snapshot.val() : liveSnapshot;
            return result;
          });
        } else {
          memberUpdates.character = liveSnapshot;
          roomWrite=firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), memberUpdates);
        }
        return roomWrite.then(function (writeResult) {
          if (writeResult && (writeResult.inventoryConflict || writeResult.journalConflict)) {
            return refreshRoom(session.code).catch(function () { return currentRoom; }).then(function () { return api.getSnapshot(); });
          }
          setCharacterSync('synced', liveSnapshot, 'local→room', syncReason);
          appendSyncEvent(liveSnapshot, 'local→room', syncReason, 'ack');
          return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
        });
      }).catch(function (error) {
        setCharacterSync(connected ? 'conflict' : 'offline', character, 'local→room', options.reason || 'edit', error);
        appendSyncEvent(character, 'local→room', options.reason || 'edit', 'error', error);
        emit();
        return api.getSnapshot();
      });
    },

    persistCampaignCharacter: function(character) {
      // Legacy no-op facade. Shared campaign snapshots are read-only history.
      return Promise.resolve(null);
    },

    syncCampaignHeroes: function(localCharacters) {
      // Legacy no-op facade. Only the active room character is synchronized.
      return Promise.resolve(null);
    },

    attachGameMaster: function () {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Этот вход доступен только создателю комнаты.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if (room.phase !== 'character-select') throw roomError('Выбор персонажей уже завершён.', 'wrong-phase');
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), {
            characterId: null,
            character: null,
            gmReady: true,
            name: 'Гейм-мастер',
            lastSeen: firebase.serverTimestamp(),
            online: true
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','wrong-phase'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    launchJourney: function () {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Открыть путь может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if (room.phase === 'journey') return room;
          if (room.phase !== 'character-select') throw roomError('Выбор персонажей ещё не начат.', 'wrong-phase');
          var members = membersOf(room);
          if (!members.length || members.some(function (member) {
            if (member.role === 'master') return !(member.gmReady || member.characterId);
            return !member.characterId ||
              member.customHeroApproval && member.customHeroApproval.status === 'pending';
          })) {
            throw roomError('Не все участники выбрали персонажей или мастер ещё не подтвердил личного героя.', 'characters-pending');
          }
          return firebase.update(roomRef(session.code), {
            phase: 'journey',
            journeyStartedAt: firebase.serverTimestamp(),
            updatedAt: firebase.serverTimestamp()
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','wrong-phase','characters-pending'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    startGame: function () {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Запустить игроков может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if (room.phase === 'playing') return room;
          if (room.phase !== 'character-select' && room.phase !== 'journey') throw roomError('Сначала откройте выбор персонажей.', 'wrong-phase');
          if (!hasPublishedScene(room.scene)) {
            throw roomError('Сначала выберите и покажите сцену.', 'scene-missing');
          }
          var players = membersOf(room, 'player');
          if (!room.testMode && (!players.length || players.some(function (member) { return !member.characterId; }))) {
            throw roomError('Не все игроки выбрали персонажей.', 'characters-pending');
          }
          return firebase.update(roomRef(session.code), {
            phase: 'playing',
            gameStartedAt: firebase.serverTimestamp(),
            updatedAt: firebase.serverTimestamp()
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','wrong-phase','scene-missing','characters-pending'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    publishScene: function (scene) {
      scene = scene || {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Настраивать сцену может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          return prepareSceneMedia(scene).then(function(preparedScene){
            var payload = sanitizeScene(preparedScene);
            payload.revision = now();
            payload.publishedAt = firebase.serverTimestamp();
            return firebase.set(firebase.ref(db, 'rooms/' + session.code + '/scene'), payload);
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','scene-too-large'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    // Publish a single token into the already visible scene. The scene editor
    // can contain unfinished background, fog and camera changes, so adding an
    // enemy during a live session must not replace the whole published scene.
    upsertSceneToken: function (token) {
      token = token || {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Добавлять жетоны на живую сцену может только мастер.', 'master-only');
        if (!token.id) throw roomError('У жетона отсутствует идентификатор.', 'scene-token-invalid');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if (!room.scene || !Array.isArray(room.scene.tokens)) throw roomError('Сначала покажите сцену игрокам.', 'scene-missing');
          return prepareSceneMedia({ tokens:[token] }).then(function (preparedScene) {
            var cleanToken = sanitizeScene({ tokens:preparedScene.tokens }).tokens[0];
            if (!cleanToken) throw roomError('Не удалось подготовить жетон.', 'scene-token-invalid');
            var tokens = room.scene.tokens.slice(0, 60), tokenId = String(cleanToken.id);
            var index = tokens.findIndex(function (item) { return item && String(item.id) === tokenId; });
            if (index >= 0) tokens[index] = cleanToken;
            else {
              if (tokens.length >= 60) throw roomError('На опубликованной сцене достигнут лимит жетонов.', 'scene-token-limit');
              tokens.push(cleanToken);
            }
            return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/scene'), {
              tokens:tokens,
              revision:now(),
              publishedAt:firebase.serverTimestamp()
            });
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','scene-missing','scene-token-invalid','scene-token-limit','scene-too-large'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    // Remove only explicitly named scene tokens. Workshop copies must never
    // require a full scene republish: that could race with a live movement or
    // another GM edit. Members, character sheets, HP and inventory are outside
    // this transaction and cannot be changed by it.
    removeSceneTokens: function (tokenIds) {
      var ids = Array.isArray(tokenIds) ? tokenIds.map(String).filter(Boolean).slice(0, 60) : [];
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Удалять жетоны с живой сцены может только мастер.', 'master-only');
        if (!ids.length) return api.getSnapshot();
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if (!room.scene || !Array.isArray(room.scene.tokens)) throw roomError('Сначала покажите сцену игрокам.', 'scene-missing');
          var wanted = Object.create(null); ids.forEach(function (id) { wanted[id] = true; });
          return firebase.runTransaction(firebase.ref(db, 'rooms/' + session.code + '/scene/tokens'), function (tokens) {
            if (!Array.isArray(tokens)) return tokens;
            return tokens.filter(function (token) { return !(token && wanted[String(token.id || '')]); });
          }).then(function () {
            return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/scene'), {
              revision: now(),
              publishedAt: firebase.serverTimestamp()
            });
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','scene-missing'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    cueCamera: function (x, y, zoom) {
      x = Math.max(0, Math.min(100, Number(x) || 0));
      y = Math.max(0, Math.min(100, Number(y) || 0));
      zoom = Math.max(0.4, Math.min(3, Number(zoom) || 1));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Направлять обзор может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          return firebase.set(firebase.ref(db, 'rooms/' + session.code + '/cameraCue'), {
            id: 'camera-' + now() + '-' + Math.random().toString(36).slice(2, 7),
            x: x, y: y, zoom: zoom, createdAt: firebase.serverTimestamp()
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    sendPing: function (x, y, options) {
      options = options || {};
      x = Math.max(0, Math.min(100, Number(x) || 0));
      y = Math.max(0, Math.min(100, Number(y) || 0));
      if (now() - lastPingWriteAt < 600) return Promise.reject(roomError('Пинг можно отправлять не чаще двух раз в секунду.', 'ping-rate-limit'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (!room.members || !room.members[user.uid]) throw roomError('Участник больше не состоит в комнате.', 'member-required');
          lastPingWriteAt = now();
          var focus = !!options.focus && room.masterUid === user.uid;
          return firebase.set(firebase.ref(db, 'rooms/' + session.code + '/ping'), {
            id: 'ping-' + lastPingWriteAt + '-' + Math.random().toString(36).slice(2, 7),
            uid: user.uid,
            x: x,
            y: y,
            focus: focus,
            zoom: Math.max(.4, Math.min(3, Number(options.zoom) || 1)),
            createdAt: firebase.serverTimestamp()
          });
        });
      }).catch(function (error) {
        if (error && ['ping-rate-limit','room-required','room-not-found','member-required'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    sendPingTrail: function (x, y, trailId, sequence) {
      x = Math.max(0, Math.min(100, Number(x) || 0));
      y = Math.max(0, Math.min(100, Number(y) || 0));
      trailId = String(trailId || '').slice(0, 80);
      sequence = Math.max(0, Math.min(10000, Math.floor(Number(sequence) || 0)));
      if (!trailId) return Promise.reject(roomError('Не задан идентификатор следа.', 'ping-trail-invalid'));
      if (now() - lastPingTrailWriteAt < 170) return Promise.reject(roomError('След пинга отправляется слишком часто.', 'ping-trail-rate-limit'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        if (!currentRoom) throw roomError('Комната больше недоступна.', 'room-not-found');
        if (!currentRoom.members || !currentRoom.members[user.uid]) throw roomError('Участник больше не состоит в комнате.', 'member-required');
        lastPingTrailWriteAt = now();
        return firebase.set(firebase.ref(db, 'rooms/' + session.code + '/pingTrail/' + user.uid), {
          id: trailId,
          uid: user.uid,
          sequence: sequence,
          x: x,
          y: y,
          createdAt: firebase.serverTimestamp()
        });
      }).catch(function (error) {
        if (error && ['ping-trail-invalid','ping-trail-rate-limit','room-required','room-not-found','member-required'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    // Опубликовать сцену как отдельную зону rooms/{code}/zones/{zoneId}
    publishZone: function (zoneId, scene) {
      zoneId = String(zoneId || '').slice(0, 100);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Управлять зонами может только мастер.', 'master-only');
        if (!zoneId) throw roomError('Не задан идентификатор зоны.', 'zone-missing');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          return prepareSceneMedia(scene).then(function(preparedScene){
            var payload = sanitizeScene(preparedScene);
            payload.revision = now();
            payload.publishedAt = firebase.serverTimestamp();
            return firebase.set(firebase.ref(db, 'rooms/' + session.code + '/zones/' + zoneId), payload);
          }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','scene-too-large','zone-missing'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    moveMasterToken: function (tokenId, targetX, targetY, origin) {
      origin=origin||{};tokenId=String(tokenId||'').slice(0,128);
      targetX=Math.max(0,Math.min(100,Number(targetX)||0));targetY=Math.max(0,Math.min(100,Number(targetY)||0));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Управлять существами может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var found=null,candidates=[{path:'scene',scene:room.scene}];
          Object.keys(room.zones||{}).forEach(function(zoneId){candidates.push({path:'zones/'+zoneId,scene:room.zones[zoneId]});});
          candidates.some(function(candidate){var tokens=candidate.scene&&Array.isArray(candidate.scene.tokens)?candidate.scene.tokens:[];var index=tokens.findIndex(function(token){return token&&String(token.id)===tokenId;});if(index<0)return false;found={path:candidate.path,scene:candidate.scene,tokens:tokens,index:index,token:tokens[index]};return true;});
          if(!found)throw roomError('Жетон существа не найден на опубликованной сцене.','token-missing');
          if(found.token.type==='hero')throw roomError('Для героя используется управление игрока.','token-invalid');
          var requestedFromX=Number(origin.x),requestedFromY=Number(origin.y),
              storedFromX=Number(found.token.x),storedFromY=Number(found.token.y),
              fromX=Math.max(0,Math.min(100,isFinite(requestedFromX)?requestedFromX:(isFinite(storedFromX)?storedFromX:0))),
              fromY=Math.max(0,Math.min(100,isFinite(requestedFromY)?requestedFromY:(isFinite(storedFromY)?storedFromY:0)));
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[],entryIndex=-1,spent=movementCells(found.scene||room.scene,fromX,fromY,targetX,targetY);
          if(combat&&combat.active){
            entryIndex=order.findIndex(function(entry){return entry&&String(entry.tokenId||'')===tokenId;});
            if(entryIndex<0||entryIndex!==Number(combat.turnIndex||0))throw roomError('В бою можно двигать только активное существо.','combat-not-turn');
            var entry=combatEntryWithRoomStatuses(room,Object.assign({},order[entryIndex]));
            var movementStatus=combatMovementStatusCheck(room,entry,fromX,fromY,targetX,targetY);
            if(!movementStatus.allowed)throw roomError(movementStatus.reason,'combat-status-blocked');
            var economy=Object.assign({movement:7,movementMax:7},entry.economy||{});if(spent>Number(economy.movement||0))throw roomError('Не хватает движения: нужно '+spent+', осталось '+Number(economy.movement||0)+' клеток.','combat-movement-spent');
            economy.movement=Math.max(0,Number(economy.movement||0)-spent);entry.economy=economy;order[entryIndex]=entry;
          }
          var stamp=now(),distance=Math.hypot(targetX-fromX,targetY-fromY),updates={};
          updates[found.path+'/tokens/'+found.index+'/x']=targetX;updates[found.path+'/tokens/'+found.index+'/y']=targetY;
          if(entryIndex>=0){updates['combat/order']=order;updates['combat/updatedAt']=stamp;}
          updates.lastMovement={id:String(origin.visualId||('gm-move-'+tokenId.slice(0,28)+'-'+stamp)).slice(0,160),uid:'',tokenId:tokenId,name:String(found.token.name||'Существо').slice(0,80),fromX:fromX,fromY:fromY,toX:targetX,toY:targetY,zoneId:found.path.indexOf('zones/')===0?found.path.slice(6):'',duration:Math.max(900,Math.min(4200,Math.round(distance*62))),startedAt:stamp};updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','token-missing','token-invalid','combat-not-turn','combat-status-blocked','combat-movement-spent'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    requestMovement: function (targetX, targetY, origin) {
      origin = origin || {};
      targetX = Math.max(0, Math.min(100, Number(targetX) || 0));
      targetY = Math.max(0, Math.min(100, Number(targetY) || 0));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'player') throw roomError('Движение доступно только игроку.', 'player-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var member = room.members && room.members[user.uid];
          if (!member || member.role !== 'player') throw roomError('Игрок не найден в комнате.', 'player-only');
          var zoneId = String(member.zone || '');
          var scene = zoneId && room.zones && room.zones[zoneId] ? room.zones[zoneId] : room.scene;
          var tokens = scene && Array.isArray(scene.tokens) ? scene.tokens : [];
          var requestedTokenId=String(origin.tokenId||'').slice(0,128),requestedParticipantKey=String(origin.participantKey||'').slice(0,160);
          var token = requestedTokenId?tokens.filter(function(item){return item&&String(item.id||'')===requestedTokenId&&(item.type==='hero'&&String(item.memberUid||'')===String(user.uid)||String(item.summonedByUid||'')===String(user.uid));})[0]:null;
          if(!token&&requestedTokenId){
            var tokenLocations=[{zoneId:'',scene:room.scene}];
            Object.keys(room.zones||{}).forEach(function(candidateZoneId){tokenLocations.push({zoneId:candidateZoneId,scene:room.zones[candidateZoneId]});});
            tokenLocations.some(function(location){
              var candidateTokens=location.scene&&Array.isArray(location.scene.tokens)?location.scene.tokens:[];
              var candidate=candidateTokens.filter(function(item){return item&&String(item.id||'')===requestedTokenId&&(item.type==='hero'&&String(item.memberUid||'')===String(user.uid)||String(item.summonedByUid||'')===String(user.uid));})[0];
              if(!candidate)return false;
              token=candidate;zoneId=location.zoneId;scene=location.scene;tokens=candidateTokens;return true;
            });
          }
          if(!token)token=tokens.filter(function (item) { return item && item.type === 'hero' && item.memberUid === user.uid; })[0];
          if (!token && (!isFinite(Number(origin.x)) || !isFinite(Number(origin.y)))) throw roomError('Мастер ещё не разместил ваш жетон на сцене.', 'token-missing');
          var request = {
            id: 'move-' + user.uid.slice(0, 10) + '-' + now(),
            uid: user.uid,
            name: member.character && member.character.name || member.name || 'Герой',
            fromX: Math.max(0, Math.min(100, Number(token ? token.x : origin.x) || 0)),
            fromY: Math.max(0, Math.min(100, Number(token ? token.y : origin.y) || 0)),
            tokenId: String(token && token.id || origin.tokenId || '').slice(0, 128),
            participantKey: requestedParticipantKey,
            toX: targetX,
            toY: targetY,
            zoneId: zoneId,
            status: 'pending',
            createdAt: now()
          };
          var battle = combatPlayerEntry(room, user.uid, requestedParticipantKey);
          if(battle.entry&&requestedParticipantKey)request.name=String(battle.entry.name||request.name).slice(0,120);
          if(!battle.entry||battle.entry.uid)assertMemberCanSubmit(room,user.uid,member);
          if (battle.combat && battle.combat.active) {
            if (battle.index < 0 || battle.index !== Number(battle.combat.turnIndex || 0)) throw roomError('Передвигаться в бою можно только в свой ход.', 'combat-not-turn');
            if(!combatEntryControlledByUid(battle.entry,user.uid))throw roomError('Этим участником управляет другой игрок.','combat-not-owner',null,'Цим учасником керує інший гравець.');
            if(battle.entry.tokenId&&String(battle.entry.tokenId)!==String(request.tokenId))throw roomError('Жетон не соответствует активному участнику.','token-invalid',null,'Жетон не відповідає активному учаснику.');
            if (combatEntryCurrentHp(battle.entry) <= 0) throw roomError('При 0 HP участник не может передвигаться.', 'combat-zero-hp', null, 'З 0 HP учасник не може пересуватися.');
            var requestMovementStatus=combatMovementStatusCheck(room,combatEntryWithRoomStatuses(room,battle.entry),request.fromX,request.fromY,request.toX,request.toY);
            if(!requestMovementStatus.allowed)throw roomError(requestMovementStatus.reason,'combat-status-blocked');
            request.cells = movementCells(scene, request.fromX, request.fromY, request.toX, request.toY);
            var moveLeft = Number(battle.entry.economy && battle.entry.economy.movement);
            if (!isFinite(moveLeft)) moveLeft = Math.max(0, Number(member.character && member.character.speed) || 7);
            if (request.cells > moveLeft) throw roomError('Не хватает движения: нужно '+request.cells+', осталось '+moveLeft+' клеток.', 'combat-movement-spent');
          }
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), { movementRequest: request }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['player-only','room-not-found','token-missing','token-invalid','combat-not-owner','combat-not-turn','combat-zero-hp','combat-movement-spent','combat-status-blocked','hero-incapacitated'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    requestMovementAs: function (requestUid, targetX, targetY, origin) {
      origin = origin || {};
      requestUid = String(requestUid || '').slice(0, 128);
      targetX = Math.max(0, Math.min(100, Number(targetX) || 0));
      targetY = Math.max(0, Math.min(100, Number(targetY) || 0));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Тестировать движение от имени героя может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var member = room.members && room.members[requestUid];
          if (!member || member.role !== 'player') throw roomError('Сначала выберите жетон героя.', 'player-missing');
          var zoneId = String(member.zone || '');
          var scene = zoneId && room.zones && room.zones[zoneId] ? room.zones[zoneId] : room.scene;
          var tokens = scene && Array.isArray(scene.tokens) ? scene.tokens : [];
          var requestedTokenId=String(origin.tokenId||'').slice(0,128),requestedParticipantKey=String(origin.participantKey||'').slice(0,160);
          var token=requestedTokenId?tokens.filter(function(item){return item&&String(item.id||'')===requestedTokenId&&(item.type==='hero'&&String(item.memberUid||'')===requestUid||String(item.summonedByUid||'')===requestUid);})[0]:null;
          if(!token&&requestedTokenId){
            var tokenLocations=[{zoneId:'',scene:room.scene}];
            Object.keys(room.zones||{}).forEach(function(candidateZoneId){tokenLocations.push({zoneId:candidateZoneId,scene:room.zones[candidateZoneId]});});
            tokenLocations.some(function(location){
              var candidateTokens=location.scene&&Array.isArray(location.scene.tokens)?location.scene.tokens:[];
              var candidate=candidateTokens.filter(function(item){return item&&String(item.id||'')===requestedTokenId&&(item.type==='hero'&&String(item.memberUid||'')===requestUid||String(item.summonedByUid||'')===requestUid);})[0];
              if(!candidate)return false;
              token=candidate;zoneId=location.zoneId;scene=location.scene;tokens=candidateTokens;return true;
            });
          }
          if(!token)token=tokens.filter(function (item) { return item && item.type === 'hero' && item.memberUid === requestUid; })[0];
          if (!token && (!isFinite(Number(origin.x)) || !isFinite(Number(origin.y)))) throw roomError('Жетон героя ещё не опубликован на сцене.', 'token-missing');
          var request = {
            id: 'move-' + requestUid.slice(0, 10) + '-' + now(), uid: requestUid,
            name: member.character && member.character.name || member.name || 'Герой',
            fromX: Math.max(0, Math.min(100, Number(token ? token.x : origin.x) || 0)), fromY: Math.max(0, Math.min(100, Number(token ? token.y : origin.y) || 0)),
            tokenId: String(token && token.id || origin.tokenId || '').slice(0, 128), participantKey:requestedParticipantKey,
            toX: targetX, toY: targetY, zoneId: zoneId, status: 'pending', createdAt: now(), testByMaster: true
          };
          var battle = combatPlayerEntry(room, requestUid, requestedParticipantKey);
          if(battle.entry&&requestedParticipantKey)request.name=String(battle.entry.name||request.name).slice(0,120);
          if(!battle.entry||battle.entry.uid)assertMemberCanSubmit(room,requestUid,member);
          if (battle.combat && battle.combat.active) {
            if (battle.index < 0 || battle.index !== Number(battle.combat.turnIndex || 0)) throw roomError('Передвигаться в бою можно только в свой ход.', 'combat-not-turn');
            if(!combatEntryControlledByUid(battle.entry,requestUid))throw roomError('Игрок не управляет этим участником.','combat-not-owner',null,'Гравець не керує цим учасником.');
            if(battle.entry.tokenId&&String(battle.entry.tokenId)!==String(request.tokenId))throw roomError('Жетон не соответствует активному участнику.','token-invalid',null,'Жетон не відповідає активному учаснику.');
            if (combatEntryCurrentHp(battle.entry) <= 0) throw roomError('При 0 HP участник не может передвигаться.', 'combat-zero-hp', null, 'З 0 HP учасник не може пересуватися.');
            var simulatedMovementStatus=combatMovementStatusCheck(room,combatEntryWithRoomStatuses(room,battle.entry),request.fromX,request.fromY,request.toX,request.toY);
            if(!simulatedMovementStatus.allowed)throw roomError(simulatedMovementStatus.reason,'combat-status-blocked');
            request.cells = movementCells(scene, request.fromX, request.fromY, request.toX, request.toY);
            var moveLeft = Number(battle.entry.economy && battle.entry.economy.movement);
            if (!isFinite(moveLeft)) moveLeft = Math.max(0, Number(member.character && member.character.speed) || 7);
            if (request.cells > moveLeft) throw roomError('Не хватает движения: нужно '+request.cells+', осталось '+moveLeft+' клеток.', 'combat-movement-spent');
          }
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + requestUid), { movementRequest: request }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','player-missing','token-missing','token-invalid','combat-not-owner','combat-not-turn','combat-zero-hp','combat-movement-spent','combat-status-blocked','hero-incapacitated'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveMovement: function (requestUid, accepted) {
      requestUid = String(requestUid || '').slice(0, 128);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Подтверждать движение может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var request = room.members && room.members[requestUid] && room.members[requestUid].movementRequest;
          if (!request || request.status !== 'pending') throw roomError('Этот запрос уже обработан.', 'request-missing');
          var requestPath = 'members/' + requestUid + '/movementRequest';
          var updates = {};
          updates[requestPath + '/status'] = accepted ? 'approved' : 'rejected';
          updates[requestPath + '/resolvedAt'] = now();
          if (accepted) {
            var zoneId = String(request.zoneId || '');
            var scene = zoneId && room.zones && room.zones[zoneId] ? room.zones[zoneId] : room.scene;
            var tokens = scene && Array.isArray(scene.tokens) ? scene.tokens : [];
            var tokenIndex = -1;
            tokens.some(function (token, index) {
              if (token && String(token.id||'')===String(request.tokenId||'') && (token.type === 'hero' && token.memberUid === requestUid || String(token.summonedByUid||'')===String(requestUid))) { tokenIndex = index; return true; }
              return false;
            });
            var scenePath = zoneId ? 'zones/' + zoneId : 'scene';
            var battle = combatPlayerEntry(room, requestUid, request.participantKey);
            if(!battle.entry||battle.entry.uid)assertMemberCanSubmit(room,requestUid,room.members&&room.members[requestUid]);
            if (battle.combat && battle.combat.active) {
              if (battle.index < 0 || battle.index !== Number(battle.combat.turnIndex || 0)) throw roomError('Ход этого участника уже завершён.', 'combat-not-turn', null, 'Хід цього учасника вже завершено.');
              if(!combatEntryControlledByUid(battle.entry,requestUid))throw roomError('Игрок не управляет этим участником.','combat-not-owner',null,'Гравець не керує цим учасником.');
              if(battle.entry.tokenId&&String(battle.entry.tokenId)!==String(request.tokenId))throw roomError('Жетон не соответствует активному участнику.','token-invalid',null,'Жетон не відповідає активному учаснику.');
              if(tokenIndex<0&&!battle.entry.uid)throw roomError('Жетон призыва больше не найден на сцене.','token-missing',null,'Жетон приклику більше не знайдено на сцені.');
              if (combatEntryCurrentHp(battle.entry) <= 0) throw roomError('При 0 HP участник не может передвигаться.', 'combat-zero-hp', null, 'З 0 HP учасник не може пересуватися.');
              var resolvedMovementStatus=combatMovementStatusCheck(room,combatEntryWithRoomStatuses(room,battle.entry),request.fromX,request.fromY,request.toX,request.toY);
              if(!resolvedMovementStatus.allowed)throw roomError(resolvedMovementStatus.reason,'combat-status-blocked');
              var spent = request.cells == null ? movementCells(scene, request.fromX, request.fromY, request.toX, request.toY) : Math.max(0, Number(request.cells) || 0);
              var battleEntry = Object.assign({}, battle.entry), battleEconomy = Object.assign({ movement:7, movementMax:7 }, battleEntry.economy || {});
              if (spent > Number(battleEconomy.movement || 0)) throw roomError('У участника больше нет движения на этот путь.', 'combat-movement-spent', null, 'В учасника більше немає руху на цей шлях.');
              battleEconomy.movement = Math.max(0, Number(battleEconomy.movement || 0) - spent);
              battleEntry.economy = battleEconomy; battle.order[battle.index] = battleEntry;
              updates['combat/order'] = battle.order;
            }
            if (tokenIndex < 0) {
              var member = room.members && room.members[requestUid] || {};
              tokenIndex = tokens.length;
              updates[scenePath + '/tokens/' + tokenIndex] = { id:String(request.tokenId||('hero-'+requestUid)),type:'hero',disposition:'hero',memberUid:requestUid,name:member.character&&member.character.name||member.name||'Герой',x:Math.max(0,Math.min(100,Number(request.toX)||0)),y:Math.max(0,Math.min(100,Number(request.toY)||0)),size:58,z:tokenIndex+10,visible:true,hidden:false,locked:false,opacity:1 };
            } else {
              updates[scenePath + '/tokens/' + tokenIndex + '/x'] = Math.max(0, Math.min(100, Number(request.toX) || 0));
              updates[scenePath + '/tokens/' + tokenIndex + '/y'] = Math.max(0, Math.min(100, Number(request.toY) || 0));
            }
            var distance = Math.hypot(Number(request.toX) - Number(request.fromX), Number(request.toY) - Number(request.fromY));
            updates.lastMovement = {
              id: request.id,
              uid: requestUid,
              tokenId: String(request.tokenId||''),
              fromX: Number(request.fromX), fromY: Number(request.fromY),
              toX: Number(request.toX), toY: Number(request.toY),
              zoneId: zoneId,
              duration: Math.max(1400, Math.min(4800, Math.round(distance * 68))),
              startedAt: now()
            };
            var view = scene && scene.view || {};
            if (view.rememberExplored !== false) {
              (scene && Array.isArray(scene.regions) ? scene.regions : []).forEach(function (region) {
                if (!region || region.kind !== 'fog' || region.visible === false || !region.id || !pointInPolygon(Number(request.toX), Number(request.toY), region.points)) return;
                if (view.visionMode === 'individual') updates['members/' + requestUid + '/exploredRegions/' + region.id] = true;
                else updates['exploredRegions/' + region.id] = true;
              });
            }
          }
          updates.updatedAt = now();
          return firebase.update(roomRef(session.code), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','request-missing','token-missing','token-invalid','combat-not-owner','combat-not-turn','combat-zero-hp','combat-movement-spent','combat-status-blocked','hero-incapacitated'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    acknowledgeMovement: function (requestId) {
      requestId = String(requestId || '').slice(0, 160);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'player') return api.getSnapshot();
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var request = room.members && room.members[user.uid] && room.members[user.uid].movementRequest;
          if (!request || request.status === 'pending' || (requestId && request.id !== requestId)) return api.getSnapshot();
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), { movementRequest: null }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && error.code === 'room-not-found') throw error;
        throw friendlyFirebaseError(error);
      });
    },

    requestAction: function (text, actionKind, speakerUid, details) {
      text = String(text || '').trim().slice(0, 1200);
      actionKind = String(actionKind || 'custom').slice(0, 40);
      speakerUid = String(speakerUid || '').slice(0, 128);
      details = details && typeof details === 'object' ? details : null;
      var abilityFromOutbox = !!(details && details.fromOutbox);
      var suppliedAbilityOperationId = String(details && details.operationId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 180);
      var abilityOperationId = actionKind === 'ability'
        ? suppliedAbilityOperationId || 'action-ability-' + now() + '-' + Math.random().toString(36).slice(2, 8)
        : '';
      var abilityDiagnostic = null;
      var abilityRequestWritten = false;
      var abilityQueueResult = {ok:false,skipped:true};
      if (!text) return Promise.resolve(api.getSnapshot());
      if ((actionKind === 'ability' || actionKind === 'ability-resource') && !tabCanWrite()) {
        return Promise.reject(roomError('Эта вкладка работает только для просмотра. Передайте управление ей перед отправкой заявки.', 'tab-read-only'));
      }
      if (actionKind === 'ability' && !abilityFromOutbox) {
        var queuedAbilityDetails = Object.assign({}, details || {});
        delete queuedAbilityDetails.operationId;
        delete queuedAbilityDetails.fromOutbox;
        abilityQueueResult = queueGameplayOperation('ability-request', abilityOperationId, {
          text:text,
          speakerUid:speakerUid,
          details:queuedAbilityDetails
        });
        if (!abilityQueueResult.ok && !connected) {
          return Promise.reject(roomError('Нет связи, а локальная очередь заявки недоступна.', abilityQueueResult.error || 'operation-queue-unavailable'));
        }
      }
      if (actionKind === 'ability' && !connected) {
        appendOperationEvent('ability-cast', abilityOperationId, 'queued-offline', {
          kind:details && details.kind || 'ability',
          name:details && details.name || ''
        });
        return Promise.resolve(gameplayOperationSnapshot('ability-request', abilityOperationId));
      }
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var targetUid = session.role === 'master' && speakerUid ? speakerUid : user.uid;
          var member = room.members && room.members[targetUid];
          if (!member || member.role !== 'player') throw roomError('Герой не найден в комнате.', 'player-missing');
          var requestedParticipantKey=String(details&&details.participantKey||'').slice(0,160),requestedBattle=combatPlayerEntry(room,targetUid,requestedParticipantKey),requestedActor=requestedBattle.entry;
          if(requestedParticipantKey&&(!requestedActor||!combatEntryControlledByUid(requestedActor,targetUid)))throw roomError('Игрок не управляет выбранным участником.','combat-not-owner',null,'Гравець не керує вибраним учасником.');
          if(!requestedActor||requestedActor.uid)assertMemberCanSubmit(room,targetUid,member);
          if(actionKind==='combat-attack'&&requestedBattle.combat&&requestedBattle.combat.active){
            if(!requestedActor||requestedBattle.index!==Number(requestedBattle.combat.turnIndex||0))throw roomError('Атаковать можно только в ход выбранного участника.','combat-not-turn',null,'Атакувати можна лише в хід вибраного учасника.');
            if(combatEntryCurrentHp(requestedActor)<=0)throw roomError('Участник с 0 HP не может атаковать.','combat-zero-hp',null,'Учасник із 0 HP не може атакувати.');
          }
          if (actionKind === 'ability') details = canonicalizeRequestedSpell(member, details);
          var combatIntent = null, preparedIntent = null;
          if (actionKind === 'combat-intent') {
            var intentCombat = room.combat, intentOrder = intentCombat && Array.isArray(intentCombat.order) ? intentCombat.order : [];
            var intentIndex = requestedParticipantKey?intentOrder.findIndex(function(entry){return entry&&String(entry.key||'')===requestedParticipantKey&&combatEntryControlledByUid(entry,targetUid);}):intentOrder.findIndex(function (entry) { return entry && String(entry.uid || '') === String(targetUid); });
            var intentTurnIndex = Math.max(0, Math.min(Math.max(0, intentOrder.length - 1), Number(intentCombat && intentCombat.turnIndex) || 0));
            if (!intentCombat || !intentCombat.active || intentIndex < 0) throw roomError('Короткое действие доступно только участнику активного боя.', 'combat-missing');
            if (intentIndex !== intentTurnIndex) throw roomError('Короткое действие можно заявить только в свой ход.', 'combat-not-turn');
            var intentEntry = combatEntryWithRoomStatuses(room, Object.assign({}, intentOrder[intentIndex]));
            var intentEconomy = Object.assign({long:1,short:1,reaction:1}, intentEntry.economy || {});
            var intentRestrictions = combatRestrictions(intentEntry);
            if (intentRestrictions.blocked.short) throw roomError(intentRestrictions.reasons[0] || 'Текущее состояние запрещает короткое действие.', 'combat-status-blocked');
            if (Number(intentEconomy.short || 0) < 1) throw roomError('Короткое действие уже израсходовано.', 'combat-action-spent');
            var intentKinds = ['push','grapple','disarm','prone','draw-item','use-item','interact','analyze','skill','custom'];
            var intentKind = intentKinds.indexOf(String(details && details.intentKind || '')) >= 0 ? String(details.intentKind) : 'custom';
            combatIntent = {
              version:1, actionCost:'short', intentKind:intentKind,
              intentLabel:String(details && details.intentLabel || '').trim().slice(0,80),
              detail:String(details && details.detail || '').trim().slice(0,240),
              targetKey:String(details && details.targetKey || '').slice(0,160),
              targetName:String(details && details.targetName || '').trim().slice(0,120),
              itemId:String(details && details.itemId || '').slice(0,120),
              itemName:String(details && details.itemName || '').trim().slice(0,120),
              participantKey:String(intentEntry.key || '').slice(0,160),
              round:Math.max(1, Number(intentCombat.round) || 1),
              submittedTurnIndex:intentTurnIndex
            };
          }
          if (actionKind === 'combat-prepare') {
            var prepareCombat = room.combat, prepareOrder = prepareCombat && Array.isArray(prepareCombat.order) ? prepareCombat.order : [];
            var prepareIndex = requestedParticipantKey?prepareOrder.findIndex(function(entry){return entry&&String(entry.key||'')===requestedParticipantKey&&combatEntryControlledByUid(entry,targetUid);}):prepareOrder.findIndex(function (entry) { return entry && String(entry.uid || '') === String(targetUid); });
            var prepareTurnIndex = Math.max(0, Math.min(Math.max(0, prepareOrder.length - 1), Number(prepareCombat && prepareCombat.turnIndex) || 0));
            if (!prepareCombat || !prepareCombat.active || prepareIndex < 0) throw roomError('Подготовка доступна только участнику активного боя.', 'combat-missing');
            if (prepareIndex !== prepareTurnIndex) throw roomError('Подготовить действие можно только в свой ход.', 'combat-not-turn');
            var prepareEntry = combatEntryWithRoomStatuses(room, Object.assign({}, prepareOrder[prepareIndex]));
            var prepareEconomy = Object.assign({long:1,short:1,reaction:1}, prepareEntry.economy || {}), prepareRestrictions = combatRestrictions(prepareEntry);
            if (prepareEntry.preparedReaction && prepareEntry.preparedReaction.text) throw roomError('У героя уже есть подготовленное действие.', 'combat-reaction-exists');
            if (prepareRestrictions.blocked.long) throw roomError(prepareRestrictions.reasons[0] || 'Текущее состояние запрещает долгое действие.', 'combat-status-blocked');
            if (Number(prepareEconomy.long || 0) < 1) throw roomError('Долгое действие уже израсходовано.', 'combat-action-spent');
            preparedIntent = normalizePreparedReactionInput(details);
            if (!preparedIntent.text) throw roomError('Опишите условие и действие.', 'combat-reaction-empty');
            preparedIntent.participantKey = String(prepareEntry.key || '').slice(0,160);
            preparedIntent.round = Math.max(1, Number(prepareCombat.round) || 1);
          }
          if (actionKind === 'ability') {
            var abilityBattle = combatHeroEntry(room, targetUid);
            if (abilityBattle.combat && abilityBattle.combat.active && abilityBattle.entry && Number(abilityBattle.entry.hp == null ? abilityBattle.entry.hpMax : abilityBattle.entry.hp) <= 0) {
              throw roomError('При 0 HP герой не может применять способности и заклинания.', 'combat-zero-hp');
            }
            if(abilityBattle.combat&&abilityBattle.combat.active&&abilityBattle.entry){
              var requestAbilityStatusBlock=combatAbilityStatusBlock(combatEntryWithRoomStatuses(room,abilityBattle.entry),details||{},[]);
              if(requestAbilityStatusBlock)throw roomError(requestAbilityStatusBlock,'combat-status-blocked');
            }
          }
          if (abilityOperationId && member.actionOperationIds && member.actionOperationIds[abilityOperationId]) {
            removeGameplayOperation(abilityOperationId);
            appendOperationEvent('ability-cast', abilityOperationId, 'already-resolved', {
              kind:details && details.kind || 'ability',
              name:details && details.name || '',
              targetUid:targetUid
            });
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          }
          if (member.actionRequest && abilityOperationId && String(member.actionRequest.id || '') === abilityOperationId) {
            removeGameplayOperation(abilityOperationId);
            appendOperationEvent('ability-cast', abilityOperationId, member.actionRequest.status === 'pending' ? 'already-pending' : 'already-resolved', {
              kind:member.actionRequest.ability && member.actionRequest.ability.kind || 'ability',
              name:member.actionRequest.ability && member.actionRequest.ability.name || '',
              targetUid:targetUid
            });
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          }
          if (member.actionRequest && (member.actionRequest.status === 'pending' || abilityFromOutbox || isManualCheckActionKind(member.actionRequest.actionKind) && ['roll-requested','roll-result'].indexOf(member.actionRequest.status) >= 0)) {
            throw roomError('Предыдущая заявка ещё ждёт решения мастера.', 'request-pending');
          }
          var request = {
            id: abilityOperationId || 'action-' + targetUid.slice(0, 10) + '-' + now(), uid: targetUid,
            name: requestedActor&&requestedParticipantKey?requestedActor.name:(member.character && member.character.name || member.name || 'Герой'),
            portrait: requestedActor&&requestedParticipantKey?requestedActor.portrait:(member.character && member.character.portrait || ''),
            text: text, actionKind: actionKind, status: 'pending', createdAt: now(),
            testByMaster: session.role === 'master'
          };
          if (combatIntent) request.intent = combatIntent;
          if (preparedIntent) { request.preparedIntent = preparedIntent; request.stage = 'pending-gm'; }
          if (details && actionKind !== 'ability' && actionKind !== 'ability-resource' && actionKind !== 'spell-learning' && actionKind !== 'combat-prepare') {
            request.details = {
              x: details.x == null ? null : Math.max(0, Math.min(100, Number(details.x) || 0)),
              y: details.y == null ? null : Math.max(0, Math.min(100, Number(details.y) || 0)),
              tokenId: String(details.tokenId || '').slice(0, 120),
              targetKey: String(details.targetKey || '').slice(0, 160),
              participantKey: requestedParticipantKey,
              weaponId: String(details.weaponId || '').slice(0, 120),
              statKey: String(details.statKey || '').slice(0, 16),
              masteryBonus: Math.max(0, Math.min(3, Number(details.masteryBonus) || 0)),
              mode: ['normal','advantage','disadvantage'].indexOf(details.mode) >= 0 ? details.mode : 'normal',
              outOfRange: details.outOfRange === true,
              distanceCells: Math.max(0, Math.min(999, Number(details.distanceCells) || 0)),
              rangeCells: Math.max(0, Math.min(999, Number(details.rangeCells) || 0))
            };
          }
          if (details && actionKind === 'ability') {
            request.ability = {
              key:String(details.key || '').slice(0,120), sourceId:String(details.sourceId || '').slice(0,120),
              name:String(details.name || '').slice(0,120), nameUk:String(details.nameUk || '').slice(0,120), kind:String(details.kind || '').slice(0,60),
              effectKind:['damage','heal','temp_hp','buff','control','cleanse','summon','movement','utility'].indexOf(details.effectKind)>=0?details.effectKind:'utility',
              actionCost:['long','short','reaction','free'].indexOf(details.actionCost)>=0?details.actionCost:'long',
              resolutionMode:['attack','save','automatic','utility'].indexOf(details.resolutionMode)>=0?details.resolutionMode:'utility',
              attackStat:['str','dex','int','cha','per','con'].indexOf(details.attackStat)>=0?details.attackStat:'',
              attackRollMode:['normal','advantage','disadvantage'].indexOf(String(details.attackRollMode||''))>=0?String(details.attackRollMode):'normal',
              damageRollMode:['normal','advantage','disadvantage'].indexOf(String(details.damageRollMode||''))>=0?String(details.damageRollMode):'normal',
              saveStat:['str','dex','int','cha','per','con'].indexOf(details.saveStat)>=0?details.saveStat:'',
              saveDC:details.saveDC==null?null:Math.max(1,Math.min(40,Number(details.saveDC)||10)),
              rangeCells:Math.max(0,Math.min(100,Number(details.rangeCells)||0)),
              aoeRadius:Math.max(0,Math.min(30,Number(details.aoeRadius)||0)),
              areaMode:['circle','square','line','cone'].indexOf(String(details.areaMode||''))>=0?String(details.areaMode):'',
              areaSize:Math.max(0,Math.min(30,Number(details.areaSize)||0)),
              areaLength:Math.max(0,Math.min(30,Number(details.areaLength)||0)),
              areaWidth:Math.max(.5,Math.min(12,Number(details.areaWidth)||1)),
              targetCount:Math.max(1,Math.min(30,Number(details.targetCount)||1)),
              damageFormula:String(details.damageFormula || '').slice(0,24), damageType:String(details.damageType || '').slice(0,50),
              healFormula:String(details.healFormula || '').slice(0,24), tempHpFormula:String(details.tempHpFormula||'').slice(0,24), tempHpFixed:Math.max(0,Math.min(999,Number(details.tempHpFixed)||0)), halfOnSave:!!details.halfOnSave,
              successDamageFormula:String(details.successDamageFormula||'').slice(0,24),failDamageFormula:String(details.failDamageFormula||'').slice(0,24),penaltyFormula:String(details.penaltyFormula||'').slice(0,24),removeStatus:String(details.removeStatus||'').slice(0,60),
              sourceDamageFormula:String(details.sourceDamageFormula||'').slice(0,24),sourceDamageStat:['str','dex','int','cha','per','con'].indexOf(details.sourceDamageStat)>=0?details.sourceDamageStat:'',sourceDamageUnresistable:details.sourceDamageUnresistable===true,healMultiplier:Math.max(0,Math.min(5,Number(details.healMultiplier)||0)),selfHealMultiplier:Math.max(0,Math.min(5,Number(details.selfHealMultiplier)||0)),martyrHpThreshold:Math.max(0,Math.min(10,Number(details.martyrHpThreshold)||0)),martyrHealMultiplier:Math.max(0,Math.min(5,Number(details.martyrHealMultiplier)||0)),
              saveStatOptions:(Array.isArray(details.saveStatOptions)?details.saveStatOptions:[]).filter(function(stat){return ['str','dex','int','cha','per','con'].indexOf(stat)>=0;}).slice(0,3),saveStatMode:String(details.saveStatMode||'')==='best'?'best':'',metalArmorDisadvantage:details.metalArmorDisadvantage===true,severeFailureMargin:Math.max(0,Math.min(20,Number(details.severeFailureMargin)||0)),secondarySaveStat:['str','dex','int','cha','per','con'].indexOf(details.secondarySaveStat)>=0?details.secondarySaveStat:'',secondarySaveDC:Math.max(0,Math.min(40,Number(details.secondarySaveDC)||0)),
              targetMode:String(details.targetMode || 'target').slice(0,24),
              durationRounds:Math.max(0,Math.min(99,Number(details.durationRounds)||0)), concentration:!!details.concentration,
              cooldown:details.cooldown&&typeof details.cooldown==='object'?{kind:String(details.cooldown.kind||'').slice(0,30),rounds:Math.max(0,Math.min(99,Number(details.cooldown.rounds)||0)),label:String(details.cooldown.label||'').slice(0,80)}:null,
              resourceKey:String(details.resourceKey || '').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100),
              resourceMax:Math.max(0,Math.min(99,Number(details.resourceMax)||0)),
              resourceUsed:Math.max(0,Math.min(99,Number(details.resourceUsed)||0)),
              resourceScopeKind:String(details.resourceScopeKind||'').slice(0,30),
              resourceScopeKey:String(details.resourceScopeKey||'').slice(0,120),
              maxUsesPerBattle:Math.max(0,Math.min(99,Number(details.maxUsesPerBattle)||0)),
              resourceBattleScopeKey:String(details.resourceBattleScopeKey||'').slice(0,120),
              resourceBattleUsed:Math.max(0,Math.min(99,Number(details.resourceBattleUsed)||0)),
              cooldownMs:Math.max(0,Math.min(31536000000,Number(details.cooldownMs)||0)),
              automationKey:String(details.automationKey||'').slice(0,80),
              conditionalStatusSaveStep:String(details.conditionalStatusSaveStep||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80),
              statusDurationRollMode:String(details.statusDurationRollMode||'')==='d6-half-up'?'d6-half-up':'',
              statusBlockedByDamageImmunity:details.statusBlockedByDamageImmunity===true,
              weaponMode:String(details.weaponMode||'').slice(0,40),
              weaponId:String(details.weaponId||'').slice(0,160),
              weaponName:String(details.weaponName||'').slice(0,120),
              damageSplit:String(details.damageSplit||'')==='ceil-half-per-target'?'ceil-half-per-target':'',
              lockRemainingTurn:details.lockRemainingTurn===true,
              resolutionPlan:sanitizeSpellResolutionPlan(details),
              animationKey:String(details.animationKey||'').slice(0,80),
              soundProfile:String(details.soundProfile||'').slice(0,50),
              iconAsset:String(details.iconAsset||'').slice(0,240),
              statuses:(Array.isArray(details.statuses)?details.statuses:[]).slice(0,8).map(function(status){return String(status&&typeof status==='object'&&(status.key||status.statusKey||status.id)||status||'').slice(0,60);}).filter(Boolean),
              casterStatuses:(Array.isArray(details.casterStatuses)?details.casterStatuses:[]).slice(0,4).map(function(status){return String(status&&typeof status==='object'&&(status.key||status.statusKey||status.id)||status||'').slice(0,60);}).filter(Boolean),
              description:String(details.description || '').slice(0,500),
              playbackMode:String(details.playbackMode||'')==='instant'?'instant':'',
              playbackVariant:['restrain','pull','roll','stable'].indexOf(String(details.playbackVariant||''))>=0?String(details.playbackVariant):'',
              saveRollMode:['normal','advantage','disadvantage'].indexOf(String(details.saveRollMode||''))>=0?String(details.saveRollMode):'normal',
              pullCells:Math.max(0,Math.min(5,Number(details.pullCells)||0)),
              pullTowardPoint:details.pullTowardPoint===true,
              collisionDamageFormula:String(details.collisionDamageFormula||'').slice(0,24),
              energyResistance:['fire','cold','elec','acid','poison','sound'].indexOf(String(details.energyResistance||''))>=0?String(details.energyResistance):'',
              energyLabel:String(details.energyLabel||'').slice(0,60),energyLabelUk:String(details.energyLabelUk||'').slice(0,60),
              zoneKind:String(details.zoneKind||'')==='silence'?'silence':'',
              movementKind:String(details.movementKind||'')==='magical'?'magical':'',
              teleportCells:Math.max(0,Math.min(30,Number(details.teleportCells)||0)),smokeRadius:Math.max(0,Math.min(5,Number(details.smokeRadius)||0)),
              summonVariant:['skeleton','fresh-undead'].indexOf(String(details.summonVariant||''))>=0?String(details.summonVariant):'',
              summonName:String(details.summonName||'').slice(0,60),
              summonNameUk:String(details.summonNameUk||'').slice(0,60),
              summonCount:Math.max(1,Math.min(3,Number(details.summonCount)||1)),
              summonHp:Math.max(1,Math.min(999,Number(details.summonHp)||1)),
              summonAc:Math.max(0,Math.min(99,Number(details.summonAc)||10)),
              summonSpeed:Math.max(0,Math.min(30,Number(details.summonSpeed)||6)),
              summonInitiative:Math.max(-20,Math.min(20,Number(details.summonInitiative)||0)),
              summonChargeCost:Math.max(1,Math.min(3,Number(details.summonChargeCost)||1)),
              summonRequirementsConfirmed:details.summonRequirementsConfirmed===true
            };
            request.target=normalizeAbilityTargeting(details.targeting);
            var usage=member.character&&member.character.abilityUsage&&member.character.abilityUsage[request.ability.resourceKey];
            var battleStartedAt=room.combat&&room.combat.active?Number(room.combat.battleStartedAt||room.combat.startedAt||0):0;
            var battleScope=request.ability.resourceScopeKind==='battle'&&battleStartedAt>0?'battle-'+battleStartedAt:'';
            if(battleScope)request.ability.resourceScopeKey=battleScope;
            var twoDayExpired=request.ability.resourceScopeKind==='two-days'&&Number(usage&&usage.availableAt)>0&&Number(usage.availableAt)<=now();
            var scopedUsed=twoDayExpired?0:(usage&&(!battleScope||String(usage.scopeKey||'')===battleScope)?Number(usage.used)||0:0);
            request.ability.resourceUsed=scopedUsed;
            if(request.ability.resourceMax&&scopedUsed>=request.ability.resourceMax)throw roomError('Заряды этой способности закончились.','ability-exhausted');
            var currentBattleScope=battleStartedAt>0?'battle-'+battleStartedAt:'',battleUsed=currentBattleScope&&usage&&String(usage.battleScopeKey||'')===currentBattleScope?Math.max(0,Number(usage.battleUsed)||0):0;
            request.ability.resourceBattleScopeKey=currentBattleScope;request.ability.resourceBattleUsed=battleUsed;
            if(request.ability.maxUsesPerBattle&&battleUsed>=request.ability.maxUsesPerBattle)throw roomError('В этом бою заклинание уже применялось. Дождитесь следующего боя.','ability-battle-limit',null,'У цьому бою закляття вже застосовувалося. Дочекайтеся наступного бою.');
            abilityDiagnostic = {
              kind: request.ability.kind || 'ability',
              name: request.ability.name,
              targetUid: targetUid,
              targetCount: request.target && request.target.mode === 'self' ? 1 : (request.target && Array.isArray(request.target.targetKeys) && request.target.targetKeys.length ? request.target.targetKeys.length : request.target && (request.target.targetKey || request.target.point) ? 1 : 0),
              targetKeys: request.target && Array.isArray(request.target.targetKeys) && request.target.targetKeys.length ? request.target.targetKeys.slice() : request.target && request.target.targetKey ? [request.target.targetKey] : []
            };
          }
          if(details&&actionKind==='ability-resource'){
            var adjustmentKey=String(details.resourceKey||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100),adjustmentMax=Math.max(0,Math.min(99,Math.floor(Number(details.max)||0))),adjustmentDelta=Number(details.delta)<0?-1:1;
            if(!adjustmentKey||!adjustmentMax)throw roomError('У способности нет изменяемого ресурса.','ability-resource-invalid');
            var adjustmentUsage=member.character&&member.character.abilityUsage&&member.character.abilityUsage[adjustmentKey],adjustmentUsed=Math.max(0,Math.min(adjustmentMax,Number(adjustmentUsage&&adjustmentUsage.used)||0));
            if(adjustmentDelta<0&&adjustmentUsed<=0)throw roomError('Все заряды уже доступны.','ability-resource-boundary');
            if(adjustmentDelta>0&&adjustmentUsed>=adjustmentMax)throw roomError('Все заряды уже потрачены.','ability-resource-boundary');
            request.resourceAdjustment={resourceKey:adjustmentKey,max:adjustmentMax,delta:adjustmentDelta,name:String(details.name||'Способность').slice(0,120)};
          }
          if(details&&actionKind==='spell-learning'){
            var spellId=String(details.spellId||'').slice(0,80);
            if(!spellId||/[.#$\[\]\/\u0000-\u001F\u007F]/.test(spellId)||['__proto__','prototype','constructor'].indexOf(spellId)>=0)throw roomError('Некорректное заклинание для изучения.','spell-learning-invalid');
            var spellRefs=member.character&&Array.isArray(member.character.spellRefs)?member.character.spellRefs:[];
            if(!spellRefs.some(function(id){return String(id)===spellId;}))throw roomError('Заклинание отсутствует в книге героя.','spell-learning-invalid');
            var learningProfile=automatedSpellProfileById(spellId);if(learningProfile&&learningProfile.automationKey==='storm-arrow-v1'&&!(Array.isArray(member.character&&member.character.weaponProfiles)&&member.character.weaponProfiles.some(combatWeaponIsRanged)))throw roomError('Для изучения «Стрелы-бури» экипируйте дальнобойное оружие.','spell-learning-prerequisite',null,'Для вивчення «Стріли-бурі» спорядіть далекобійну зброю.');
            if(learningProfile&&learningProfile.automationKey==='rot-ray-v1'&&combatStat(member.character,'int')<2&&combatStat(member.character,'cha')<2)throw roomError('Для изучения «Луча Гнили» нужны Интеллект 2+ или Харизма 2+.','spell-learning-prerequisite',null,'Для вивчення «Променя Гнилі» потрібні Інтелект 2+ або Харизма 2+.');
            if(member.character.spellsLearned&&member.character.spellsLearned[spellId]===true)throw roomError('Это заклинание уже изучено.','spell-already-learned');
            var learningPlan=sanitizeSpellLearningPlan(spellId),learningProgress=member.character&&member.character.spellLearningProgress&&member.character.spellLearningProgress[spellId];
            if(learningProgress&&learningProgress.locked===true)throw roomError('После прошлых провалов это заклинание больше нельзя изучить этим героем.','spell-learning-locked',null,'Після минулих провалів це закляття більше не можна вивчити цим героєм.');
            request.learning={spellId:spellId,name:String(details.name||'Заклинание').slice(0,120),nameUk:String(details.nameUk||details.name||'Закляття').slice(0,120),learnType:String(details.learnType||'').slice(0,30),learnText:String(details.learnText||'').slice(0,500),plan:learningPlan,previousFailures:Math.max(0,Number(learningProgress&&learningProgress.failureCount)||0),previousSuccesses:Math.max(0,Number(learningProgress&&learningProgress.successCount)||0),breakRequired:Math.max(0,Number(learningProgress&&learningProgress.successCount)||0)>0&&String(learningPlan&&learningPlan.retry&&learningPlan.retry.kind||'')==='break'};
          }
          if (abilityDiagnostic) appendOperationEvent('ability-cast', request.id, 'sending-request', abilityDiagnostic);
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + targetUid), { actionRequest: request }).then(function () {
            abilityRequestWritten = true;
            if (!removeGameplayOperation(request.id)) appendOperationEvent('ability-cast', request.id, 'queue-remove-failed', abilityDiagnostic);
            if (abilityDiagnostic) appendOperationEvent('ability-cast', request.id, 'pending-gm', abilityDiagnostic);
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (abilityOperationId) appendOperationEvent('ability-cast', abilityOperationId, abilityRequestWritten?'request-refresh-failed':'request-failed', abilityDiagnostic || {kind:'ability'}, error);
        if (abilityOperationId) markGameplayOperationError(abilityOperationId, error);
        if (abilityOperationId && terminalGameplayError(error)) removeGameplayOperation(abilityOperationId);
        if (abilityRequestWritten) return api.getSnapshot();
        if (!abilityFromOutbox && abilityQueueResult.ok && !terminalGameplayError(error)) {
          return gameplayOperationSnapshot('ability-request', abilityOperationId);
        }
        if (error && ['room-required','room-not-found','player-missing','request-pending','ability-exhausted','ability-battle-limit','combat-zero-hp','combat-missing','combat-not-owner','combat-not-turn','combat-status-blocked','combat-action-spent','combat-weapon-invalid','spell-learning-invalid','spell-learning-prerequisite','spell-already-learned','spell-learning-locked','spell-invalid','spell-not-owned','spell-not-learned','spell-not-prepared','spell-disabled-until-rest','spell-trigger-only','hero-incapacitated'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    rollSpellLearning: function (requestId, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,180);simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Проверку изучения бросает игрок.','player-only',null,'Перевірку вивчення кидає гравець.');
        var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');if(session.role==='master'&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,learning=request&&request.learning,plan=learning&&learning.plan,status=String(request&&request.status||'');
          if(!request||request.id!==requestId||request.actionKind!=='spell-learning'||!plan||['learning-roll-ready','learning-failure-roll-ready'].indexOf(status)<0)throw roomError('Этот бросок изучения уже выполнен или отменён.','request-missing',null,'Цей кидок вивчення вже виконано або скасовано.');
          var stamp=now(),nextRequest,event,rollItems=[],consumedNextCheckEffects=[];
          if(status==='learning-roll-ready'){
            var stats=(plan.check&&Array.isArray(plan.check.statOptions)?plan.check.statOptions:[]),statKey=stats[0]||'int';if(plan.check&&plan.check.choose==='best'&&stats.length)statKey=stats.reduce(function(best,key){return combatStat({stats:member.character&&member.character.stats||{},spellLearningEffects:member.character&&member.character.spellLearningEffects||[]},key)>combatStat({stats:member.character&&member.character.stats||{},spellLearningEffects:member.character&&member.character.spellLearningEffects||[]},best)?key:best;},stats[0]);
            var modifier=combatStat({stats:member.character&&member.character.stats||{},spellLearningEffects:member.character&&member.character.spellLearningEffects||[]},statKey),natural=rollDie(20),total=natural+modifier,dc=Math.max(1,Number(plan.check&&plan.check.dc)||10),success=natural===20||(natural!==1&&total>=dc),criticalFailure=!!(plan.failure&&plan.failure.critical&&natural<=Number(plan.failure.critical.naturalMax||0)&&total<Number(plan.failure.critical.totalBelow||0)),result={roll:natural,rolls:[natural],rollMode:'normal',modifier:modifier,total:total,dc:dc,success:success,criticalFailure:criticalFailure,stat:statKey,rolledAt:stamp};
            consumedNextCheckEffects=(Array.isArray(member.character&&member.character.spellLearningEffects)?member.character.spellLearningEffects:[]).filter(function(effect){return effect&&String(effect.until||'')==='next-learning-check';});
            var failure=plan.failure||{},fixedFormula=String(failure.damageFormula||''),formulaChoice=!success&&!fixedFormula&&failure.gmChoosesFormula&&failure.damageFormulaChoices&&failure.damageFormulaChoices.length,consequenceChoice=!success&&failure.consequenceChoices&&failure.consequenceChoices.length,needsChoice=formulaChoice||consequenceChoice,nextStatus=success||!fixedFormula&&!needsChoice?'learning-roll-result':needsChoice?'learning-failure-choice':'learning-failure-roll-ready';
            nextRequest=Object.assign({},request,{status:nextStatus,stage:success?'learning-success-result':nextStatus==='learning-failure-roll-ready'?'waiting-learning-failure-roll':nextStatus==='learning-failure-choice'?'waiting-gm-failure-consequence':'learning-failure-result',learningResult:result,resultAt:stamp,learningFailureFormula:fixedFormula||'',learningFailureConsequence:''});
            rollItems=[{sides:20,value:natural,total:total,statLabel:'Изучение · '+String(learning.name||'заклинание'),outcome:natural===20?'critical-success':natural===1?'critical-fail':''}];event={id:'spell-learning-roll-'+request.id,kind:success?'spell-learning-success-roll':'spell-learning-fail-roll',name:request.name||member.name||'Герой',portrait:request.portrait||'',text:'Изучение «'+String(learning.name||'заклинание')+'»: d20 '+natural+(modifier?' '+(modifier>0?'+ ':'− ')+Math.abs(modifier):'')+' = '+total+' против DC '+dc+' — '+(success?'успех':'провал')+'.',textUk:'Вивчення «'+String(learning.nameUk||learning.name||'закляття')+'»: d20 '+natural+(modifier?' '+(modifier>0?'+ ':'− ')+Math.abs(modifier):'')+' = '+total+' проти СК '+dc+' — '+(success?'успіх':'провал')+'.',roll:natural,total:total,dc:dc,success:success,rolls:rollItems,ts:stamp,revealAt:stamp+2800};
          }else{
            var formula=String(request.learningFailureFormula||plan.failure&&plan.failure.damageFormula||'');if(!/^\d{1,2}d(?:4|6|8|10|12|20|100)(?:[+-]\d{1,3})?$/.test(formula))throw roomError('Мастер ещё не выбрал кубики последствий.','roll-required',null,'Майстер ще не вибрав кубики наслідків.');
            var rolled=rollFormula(formula,false),failureDamage=Math.max(0,Number(rolled.total)||0);nextRequest=Object.assign({},request,{status:'learning-failure-result',stage:'learning-failure-result',failureRoll:{formula:formula,rolls:rolled.rolls||[],total:failureDamage,rolledAt:stamp},resultAt:stamp});var match=formula.match(/d(4|6|8|10|12|20|100)/i),sides=Number(match&&match[1])||6;rollItems=(rolled.rolls||[]).map(function(value){return{sides:sides,value:value,total:value,statLabel:'Последствие изучения',scoreKind:'damage'};});event={id:'spell-learning-failure-damage-'+request.id,kind:'spell-learning-failure-damage',name:request.name||member.name||'Герой',portrait:request.portrait||'',text:'Последствие провала «'+String(learning.name||'заклинание')+'»: '+formula+' = '+failureDamage+' урона.',textUk:'Наслідок провалу «'+String(learning.nameUk||learning.name||'закляття')+'»: '+formula+' = '+failureDamage+' шкоди.',damage:failureDamage,damageFormula:formula,damageRolls:rolled.rolls||[],rolls:rollItems,ts:stamp,revealAt:stamp+2600};
          }
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){if(!current||current.id!==request.id||current.status!==status)return;return nextRequest;}).then(function(transaction){if(!transaction||!transaction.committed)throw roomError('Этот бросок изучения уже выполнен или отменён.','request-missing');var updates={combatEvent:event,updatedAt:stamp};if(consumedNextCheckEffects.length){updates['members/'+requestUid+'/character/spellLearningEffects']=(Array.isArray(member.character&&member.character.spellLearningEffects)?member.character.spellLearningEffects:[]).filter(function(effect){return !effect||String(effect.until||'')!=='next-learning-check';});updates['members/'+requestUid+'/character/revision']=firebase.increment(1);updates['members/'+requestUid+'/character/updatedAt']=stamp;updates['members/'+requestUid+'/character/updatedBy']=user.uid;updates['members/'+requestUid+'/character/source']='spell-learning-check';}return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});});
        });
      }).catch(function(error){if(error&&['player-only','master-only','room-not-found','request-missing','roll-required'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    prepareSpellLearningFailure: function (requestUid, selectedValue) {
      requestUid=String(requestUid||'').slice(0,128);selectedValue=String(selectedValue||'').replace(/\s+/g,'');
      return ensureReady().then(function(user){var session=readSession();if(!session||session.role!=='master')throw roomError('Последствие провала выбирает мастер.','master-only',null,'Наслідок провалу обирає Майстер.');return readRoom(session.code).then(function(room){if(!room||room.masterUid!==user.uid)throw roomError('Комната больше недоступна.','room-not-found');var request=room.members&&room.members[requestUid]&&room.members[requestUid].actionRequest,failure=request&&request.learning&&request.learning.plan&&request.learning.plan.failure||{},formulaChoices=failure.damageFormulaChoices||[],consequenceChoices=failure.consequenceChoices||[],consequence=consequenceChoices.find(function(choice){return choice&&String(choice.key||'')===selectedValue;});if(!request||request.status!=='learning-failure-choice'||formulaChoices.indexOf(selectedValue)<0&&!consequence)throw roomError('Этот вариант последствий недоступен.','request-missing');var stamp=now(),next=Object.assign({},request,consequence?{status:'learning-roll-result',stage:'learning-failure-result',learningFailureConsequence:selectedValue,learningFailureFormula:'',configuredAt:stamp,configuredBy:user.uid}:{status:'learning-failure-roll-ready',stage:'waiting-learning-failure-roll',learningFailureFormula:selectedValue,learningFailureConsequence:'',configuredAt:stamp,configuredBy:user.uid});return firebase.update(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),next).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});});}).catch(function(error){if(error&&['master-only','room-not-found','request-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    resolveSpellLearning: function (requestUid, options) {
      requestUid=String(requestUid||'').slice(0,128);options=options&&typeof options==='object'?options:{};
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Итог изучения подтверждает мастер.','master-only');var abortCode='',stamp=now();
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,learning=request&&request.learning,plan=learning&&learning.plan,result=request&&request.learningResult,allowed=['learning-roll-result','learning-failure-result'];
          if(!member||!member.character||!request||request.actionKind!=='spell-learning'||!plan||!result||allowed.indexOf(String(request.status||''))<0){abortCode='request-missing';return;}
          var success=options.success==null?result.success===true:options.success===true,spellId=String(learning.spellId||''),character=member.character,progress=Object.assign({failureCount:0,successCount:0},character.spellLearningProgress&&character.spellLearningProgress[spellId]||{}),failure=plan.failure||{},failureChoice=(failure.consequenceChoices||[]).find(function(choice){return choice&&String(choice.key||'')===String(request.learningFailureConsequence||'');})||null,effectiveFailure=failureChoice?Object.assign({},failure,failureChoice):failure,successesRequired=Math.max(1,Number(plan.check&&plan.check.successesRequired)||1),previousSuccesses=Math.max(0,Number(progress.successCount)||0),successCount=success?Math.min(successesRequired,previousSuccesses+1):previousSuccesses,learned=success&&successCount>=successesRequired,partialSuccess=success&&!learned,damage=success?0:Math.max(0,Number(request.failureRoll&&request.failureRoll.total)||0)+Math.max(0,Number(effectiveFailure.flatSelfDamage)||0),beforeHp=Math.max(0,Number(character.hpCur)||0),afterHp=Math.max(0,beforeHp-damage);
          character.spellsLearned=Object.assign({},character.spellsLearned||{});character.spellLearningProgress=Object.assign({},character.spellLearningProgress||{});character.spellLearningEffects=Array.isArray(character.spellLearningEffects)?character.spellLearningEffects.slice(0,18):[];
          if(success){if(learned)character.spellsLearned[spellId]=true;character.spellLearningProgress[spellId]={failureCount:Math.max(0,Number(progress.failureCount)||0),successCount:successCount,successesRequired:successesRequired,learnedAt:learned?stamp:Math.max(0,Number(progress.learnedAt)||0),lastSuccessAt:stamp,lastResult:learned?'success':'progress',retryKind:partialSuccess?String(plan.retry&&plan.retry.kind||'break'):'',retryBlocked:false,breakRequired:partialSuccess&&String(plan.retry&&plan.retry.kind||'')==='break',locked:false};}
          else{
            var failureCount=Math.max(0,Number(progress.failureCount)||0)+1,locked=!!(failure.lockCatalogForCharacter&&failure.maxFailures&&failureCount>=Number(failure.maxFailures)),failureRetryKind=String(plan.retry&&plan.retry.kind||'rest');character.hpCur=afterHp;
            character.spellLearningProgress[spellId]={failureCount:failureCount,successCount:successCount,successesRequired:successesRequired,lastFailureAt:stamp,lastResult:'failure',retryKind:failureRetryKind,retryBlocked:failureRetryKind!=='immediate',breakRequired:failureRetryKind==='break',locked:locked,damage:damage,damageType:String(effectiveFailure.damageType||''),consequenceChoice:String(failureChoice&&failureChoice.key||''),consequences:[].concat(failure.consequences||[],failureChoice&&failureChoice.consequences||[]),criticalConsequence:result.criticalFailure&&failure.critical?String(failure.critical.consequence||''):''};
            if(effectiveFailure.statPenalty&&effectiveFailure.statPenalty.stat&&effectiveFailure.statPenalty.amount){character.spellLearningEffects=character.spellLearningEffects.filter(function(effect){return !effect||effect.spellId!==spellId||String(effect.until||'')!=='next-learning-check';});character.spellLearningEffects.push({id:'learning-strain-'+spellId+'-'+stamp,spellId:spellId,stat:String(effectiveFailure.statPenalty.stat),amount:Number(effectiveFailure.statPenalty.amount)||0,until:String(effectiveFailure.statPenalty.until||'rest'),source:'spell-learning-failure',createdAt:stamp});}
            (Array.isArray(effectiveFailure.temporaryEffects)?effectiveFailure.temporaryEffects:[]).forEach(function(effect,effectIndex){character.spellLearningEffects=character.spellLearningEffects.filter(function(active){return !active||active.spellId!==spellId||String(active.kind||'')!==String(effect.kind||'')||String(active.stat||'')!==String(effect.stat||'')||String(active.until||'')!==String(effect.until||'');});character.spellLearningEffects.push({id:'learning-effect-'+spellId+'-'+effectIndex+'-'+stamp,spellId:spellId,kind:String(effect.kind||''),stat:String(effect.stat||''),amount:Number(effect.amount)||0,until:String(effect.until||''),label:String(effect.label||'').slice(0,180),labelUk:String(effect.labelUk||effect.label||'').slice(0,180),source:'spell-learning-failure',createdAt:stamp});});
          }
          character.revision=Math.max(0,Number(character.revision)||0)+1;character.updatedAt=stamp;character.updatedBy=user.uid;character.source=learned?'spell-learning-success':partialSuccess?'spell-learning-progress':'spell-learning-failure';member.character=character;request.status=learned?'approved':partialSuccess?'learning-progress':'learning-failed';request.stage=learned?'learned':partialSuccess?'break-required':'failed';request.resolvedAt=stamp;request.finalOutcome=learned?'success':partialSuccess?'progress':'failure';request.appliedFailureDamage=damage;request.learningSuccessCount=successCount;request.learningSuccessesRequired=successesRequired;member.actionRequest=request;
          var failureTemporaryEffects=success?[]:[].concat(effectiveFailure.temporaryEffects||[]),failureTemporaryText=failureTemporaryEffects.map(function(effect){return String(effect.label||'');}).filter(Boolean).join(', '),failureTemporaryTextUk=failureTemporaryEffects.map(function(effect){return String(effect.labelUk||effect.label||'');}).filter(Boolean).join(', '),failureRetryImmediate=!success&&String(plan.retry&&plan.retry.kind||'')==='immediate';
          var messageId='spell-learning-result-'+stamp,needsBreak=String(plan.retry&&plan.retry.kind||'')==='break',progressSuffix=needsBreak?' Перед следующей попыткой нужен перерыв.':' Можно сразу выполнить следующую проверку.',progressSuffixUk=needsBreak?' Перед наступною спробою потрібна перерва.':' Наступну перевірку можна виконати одразу.',progressText='Успешная проверка изучения «'+String(learning.name||'Заклинание')+'»: '+successCount+' / '+successesRequired+'.'+progressSuffix,progressTextUk='Успішна перевірка вивчення «'+String(learning.nameUk||learning.name||'Закляття')+'»: '+successCount+' / '+successesRequired+'.'+progressSuffixUk;member.messages=Object.assign({},member.messages||{});member.messages[messageId]={id:messageId,uid:requestUid,kind:success?'action-approved':'action-rejected',name:request.name||member.name||'Герой',portrait:request.portrait||'',text:learned?'Заклинание изучено: '+String(learning.name||'Заклинание'):partialSuccess?progressText:'Изучение провалено: '+String(learning.name||'Заклинание')+(failureChoice&&failureChoice.label?' · '+failureChoice.label:'')+(damage?' · урон '+damage:'')+(failureTemporaryText?' · '+failureTemporaryText:'')+(failureRetryImmediate?' · следующую проверку можно выполнить сразу':'')+(character.spellLearningProgress[spellId].locked?' · дальнейшее изучение заблокировано':''),textUk:learned?'Закляття вивчено: '+String(learning.nameUk||learning.name||'Закляття'):partialSuccess?progressTextUk:'Вивчення провалено: '+String(learning.nameUk||learning.name||'Закляття')+(failureChoice&&(failureChoice.labelUk||failureChoice.label)?' · '+String(failureChoice.labelUk||failureChoice.label):'')+(damage?' · шкода '+damage:'')+(failureTemporaryTextUk?' · '+failureTemporaryTextUk:'')+(failureRetryImmediate?' · наступну перевірку можна виконати одразу':'')+(character.spellLearningProgress[spellId].locked?' · подальше вивчення заблоковано':''),ts:stamp};
          if(room.combat&&room.combat.active){var order=Array.isArray(room.combat.order)?room.combat.order:[],index=order.findIndex(function(entry){return entry&&String(entry.uid||'')===requestUid;});if(index>=0){order[index]=Object.assign({},order[index],{hp:afterHp,spellLearningEffects:character.spellLearningEffects});room.combat.order=order;room.combat.updatedAt=stamp;}}
          room.combatEvent={id:'spell-learning-result-'+request.id,kind:learned?'spell-learning-success':partialSuccess?'spell-learning-progress':'spell-learning-failure',name:request.name||member.name||'Герой',portrait:request.portrait||'',text:learned?'Изучает «'+String(learning.name||'заклинание')+'».':partialSuccess?progressText:'Не смог изучить «'+String(learning.name||'заклинание')+'».'+(failureChoice&&failureChoice.label?' '+failureChoice.label+'.':'')+(damage?' Получает '+damage+' урона.':'')+(failureTemporaryText?' Последствия: '+failureTemporaryText+'.':'')+(failureRetryImmediate?' Следующую проверку можно выполнить сразу.':''),textUk:learned?'Вивчає «'+String(learning.nameUk||learning.name||'закляття')+'».':partialSuccess?progressTextUk:'Не зміг вивчити «'+String(learning.nameUk||learning.name||'закляття')+'».'+(failureChoice&&(failureChoice.labelUk||failureChoice.label)?' '+String(failureChoice.labelUk||failureChoice.label)+'.':'')+(damage?' Отримує '+damage+' шкоди.':'')+(failureTemporaryTextUk?' Наслідки: '+failureTemporaryTextUk+'.':'')+(failureRetryImmediate?' Наступну перевірку можна виконати одразу.':''),success:success,learned:learned,successCount:successCount,successesRequired:successesRequired,damage:damage,temporaryEffects:failureTemporaryEffects.map(function(effect){return{kind:String(effect.kind||''),stat:String(effect.stat||''),amount:Number(effect.amount)||0,until:String(effect.until||''),label:String(effect.label||''),labelUk:String(effect.labelUk||effect.label||'')};}),retryKind:String(plan.retry&&plan.retry.kind||''),ts:stamp,revealAt:stamp+900};room.updatedAt=stamp;return room;
        }).then(function(transaction){if(!transaction||!transaction.committed){if(abortCode==='room-not-found')throw roomError('Комната больше недоступна.','room-not-found');if(abortCode==='master-only')throw roomError('Эта комната принадлежит другому мастеру.','master-only');throw roomError('Итог изучения уже изменился.','request-missing');}currentRoom=transaction.snapshot.val();emit();return api.getSnapshot();});
      }).catch(function(error){if(error&&['master-only','room-not-found','request-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    configureCombatIntent: function (requestUid, resolution) {
      requestUid = String(requestUid || '').slice(0, 128);
      resolution = resolution && typeof resolution === 'object' ? resolution : {};
      var modes = ['check','contest','save'], stats = ['str','dex','int','cha','per','con'];
      var mode = modes.indexOf(resolution.mode) >= 0 ? resolution.mode : 'check';
      var actorStat = stats.indexOf(resolution.actorStat) >= 0 ? resolution.actorStat : 'str';
      var targetStat = stats.indexOf(resolution.targetStat) >= 0 ? resolution.targetStat : (mode === 'save' ? 'dex' : 'str');
      var dc = Math.max(1, Math.min(40, Math.floor(Number(resolution.dc) || 10)));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Назначать проверку может только мастер.', 'master-only');
        var abortCode = '', stamp = now();
        return firebase.runTransaction(roomRef(session.code), function (room) {
          if (!room) { abortCode = 'room-not-found'; return; }
          if (room.masterUid !== user.uid) { abortCode = 'master-only'; return; }
          var member = room.members && room.members[requestUid], request = member && member.actionRequest;
          var combat = room.combat, order = combat && Array.isArray(combat.order) ? combat.order.slice() : [];
          var combatIntentRequest=!!(request&&request.actionKind==='combat-intent'),manualActionRequest=!!(request&&isManualCheckActionKind(request.actionKind));
          if (!request || !manualActionRequest || request.status !== 'pending' || combatIntentRequest&&!request.intent) { abortCode = 'request-missing'; return; }
          var entry={name:request.name||member&&member.name||'Герой',portrait:request.portrait||'',stats:member&&member.character&&member.character.stats||{}},targetKey='';
          if(combatIntentRequest){
            if (!combat || !combat.active || !order.length) { abortCode = 'combat-missing'; return; }
            var index = order.findIndex(function (row) { return row && String(row.key || '') === String(request.intent.participantKey || ''); });
            var turnIndex = Math.max(0, Math.min(order.length - 1, Number(combat.turnIndex) || 0));
            if (index < 0) { abortCode = 'combat-participant-missing'; return; }
            if (index !== turnIndex) { abortCode = 'combat-not-turn'; return; }
            entry = combatEntryWithRoomStatuses(room, Object.assign({}, order[index]));
            var economy = Object.assign({long:1,short:1,reaction:1}, entry.economy || {}), restrictions = combatRestrictions(entry);
            if (restrictions.blocked.short) { abortCode = 'combat-status-blocked'; return; }
            if (Number(economy.short || 0) < 1) { abortCode = 'combat-action-spent'; return; }
            targetKey=request.intent.targetKey||'';
            var targetIndex = targetKey ? order.findIndex(function (target) { return target && String(target.key || '') === String(targetKey); }) : -1;
            if ((mode === 'contest' || mode === 'save') && targetIndex < 0) { abortCode = 'combat-target-invalid'; return; }
            economy.short = Math.max(0, Number(economy.short || 0) - 1);
            if (restrictions.slowed) economy.long = 0;
            entry.economy = economy; order[index] = entry;
          }else mode='check';
          request = Object.assign({}, request, {
            status:'roll-requested', stage:'waiting-roll', rollRequestedAt:stamp,
            resolution:{mode:mode,actorStat:actorStat,targetStat:targetStat,dc:dc,targetKey:targetKey,configuredAt:stamp,configuredBy:user.uid},
            resolutionOperationId:'action-check-roll-' + request.id
          });
          member.actionRequest = request;if(combatIntentRequest){room.combat.order = order;room.combat.updatedAt = stamp;}
          room.combatEvent = {id:'action-check-'+request.id,kind:'combat-intent-check',name:request.name||entry.name||'Герой',portrait:request.portrait||entry.portrait||'',text:'Мастер назначает '+(mode==='contest'?'встречную проверку':mode==='save'?'спасбросок цели':'проверку')+' для действия: '+request.text,actionType:combatIntentRequest?'short':'free',manualResolution:true,ts:stamp};
          room.updatedAt = stamp; return room;
        }).then(function (result) {
          if (!result || !result.committed) {
            var messages = {'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Бой уже завершён.','combat-participant-missing':'Участник боя больше не найден.','combat-not-turn':'Ход уже перешёл к другому участнику.','combat-status-blocked':'Текущее состояние запрещает короткое действие.','combat-action-spent':'Короткое действие уже израсходовано.','combat-target-invalid':'Для этой проверки нужна действующая цель.'};
            throw roomError(messages[abortCode] || 'Эта заявка уже обработана.', abortCode || 'request-missing');
          }
          return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','request-missing','combat-missing','combat-participant-missing','combat-not-turn','combat-status-blocked','combat-action-spent','combat-target-invalid'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    rollCombatIntent: function (requestId, simulatedPlayerUid) {
      requestId = String(requestId || '').slice(0, 180);
      simulatedPlayerUid = String(simulatedPlayerUid || '').slice(0, 128);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || (session.role !== 'player' && session.role !== 'master')) throw roomError('Назначенную проверку бросает игрок.', 'player-only');
        var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;
        if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if(session.role==='master'&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member = room.members && room.members[requestUid], request = member && member.actionRequest;
          var combatIntentRequest=!!(request&&request.actionKind==='combat-intent'),manualActionRequest=!!(request&&isManualCheckActionKind(request.actionKind));
          if (!request || request.id !== requestId || !manualActionRequest || request.status !== 'roll-requested' || !request.resolution) throw roomError('Эта проверка уже выполнена или отменена.', 'request-missing');
          var combat = room.combat, order = combat && Array.isArray(combat.order) ? combat.order.slice() : [];
          var actor=null,resolution=request.resolution;
          if(combatIntentRequest){
            if (!combat || !combat.active) throw roomError('Бой уже завершён.', 'combat-missing');
            var actorIndex = order.findIndex(function (entry) { return entry && String(entry.key || '') === String(request.intent && request.intent.participantKey || ''); });
            if (actorIndex < 0) throw roomError('Участник боя больше не найден.', 'combat-participant-missing');
            actor = combatEntryWithRoomStatuses(room, Object.assign({}, order[actorIndex]));
          }else actor={name:request.name||member&&member.name||'Герой',portrait:request.portrait||'',stats:member&&member.character&&member.character.stats||{}};
          var targetIndex = resolution.targetKey ? order.findIndex(function (entry) { return entry && String(entry.key || '') === String(resolution.targetKey); }) : -1;
          var target = targetIndex >= 0 ? combatEntryWithRoomStatuses(room, Object.assign({}, order[targetIndex])) : null;
          if ((resolution.mode === 'contest' || resolution.mode === 'save') && !target) throw roomError('Цель проверки больше недоступна.', 'combat-target-invalid');
          var actorRoll=rollCombatStatusD20(actor,resolution.actorStat,'check','normal',{room:room,target:target}),actorNatural=actorRoll.natural, actorModifier = combatStat(actor, resolution.actorStat), actorTotal = actorNatural + actorModifier;
          var targetNatural = null, targetModifier = 0, targetTotal = null, targetRoll=null, success = null;
          if (resolution.mode === 'contest') { targetRoll=rollCombatStatusD20(target,resolution.targetStat,'check','normal',{room:room,target:actor});targetNatural=targetRoll.natural; targetModifier = combatStat(target, resolution.targetStat); targetTotal = targetNatural + targetModifier; success = actorNatural === 20 || (actorNatural !== 1 && actorTotal >= targetTotal); }
          else if (resolution.mode === 'save') { targetRoll=rollCombatStatusD20(target,resolution.targetStat,'save','normal',{room:room,target:actor});targetNatural=targetRoll.natural; targetModifier = combatStat(target, resolution.targetStat); targetTotal = targetNatural + targetModifier; success = targetNatural === 1 || (targetNatural !== 20 && targetTotal < Number(resolution.dc || 10)); }
          else success = actorNatural === 20 || (actorNatural !== 1 && actorTotal >= Number(resolution.dc || 10));
          var stamp = now(), rolls = actorRoll.rolls.map(function(value){return{sides:20,value:value,total:value+actorModifier,statLabel:actor.name||'Герой',outcome:value===20?'critical-success':value===1?'critical-fail':'',kept:value===actorNatural,rollMode:actorRoll.mode};});
          if (targetNatural != null) rolls=rolls.concat(targetRoll.rolls.map(function(value){return{sides:20,value:value,total:value+targetModifier,statLabel:target.name||'Цель',outcome:value===20?'critical-success':value===1?'critical-fail':'',kept:value===targetNatural,rollMode:targetRoll.mode};}));
          var result = {mode:resolution.mode,actorRoll:actorNatural,actorRolls:actorRoll.rolls,actorRollMode:actorRoll.mode,actorModifier:actorModifier,actorTotal:actorTotal,targetRoll:targetNatural,targetRolls:targetRoll&&targetRoll.rolls||[],targetRollMode:targetRoll&&targetRoll.mode||'normal',targetModifier:targetModifier,targetTotal:targetTotal,dc:resolution.dc,success:!!success,rolls:rolls,rolledAt:stamp};
          var nextRequest = Object.assign({}, request, {status:'roll-result',stage:'roll-result',result:result,resultAt:stamp});
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){
            if(!current||current.id!==request.id||!isManualCheckActionKind(current.actionKind)||current.status!=='roll-requested')return;
            return nextRequest;
          }).then(function(transaction){
            if(!transaction||!transaction.committed)throw roomError('Эта проверка уже выполнена или отменена.','request-missing');
            var updates = {};
            updates.combatEvent = {id:'combat-intent-result-'+request.id,kind:success?'combat-intent-success':'combat-intent-fail',name:request.name||actor.name||'Герой',portrait:request.portrait||actor.portrait||'',text:(success?'Успех: ':'Провал: ')+request.text+'. ГМ решает итог.',rolls:rolls,success:!!success,manualResolution:true,ts:stamp};
            if(combat&&combat.active)updates['combat/updatedAt'] = stamp;updates.updatedAt = stamp;
            return firebase.update(roomRef(session.code), updates).then(function () { return refreshRoom(session.code).then(function () { return api.getSnapshot(); }); });
          });
        });
      }).catch(function (error) {
        if (error && ['player-only','master-only','room-not-found','request-missing','combat-missing','combat-participant-missing','combat-target-invalid'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    finishCombatIntent: function (requestUid, accepted, notifyPlayer) {
      requestUid = String(requestUid || '').slice(0, 128);
      notifyPlayer = notifyPlayer !== false;
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Завершать проверку может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var member = room.members && room.members[requestUid], request = member && member.actionRequest;
          if (!request || !isManualCheckActionKind(request.actionKind) || ['roll-requested','roll-result'].indexOf(request.status) < 0) throw roomError('Эта заявка уже завершена.', 'request-missing');
          if (accepted && request.status !== 'roll-result') throw roomError('Сначала дождитесь броска игрока.', 'roll-required');
          var stamp = now(), finalStatus = accepted ? 'approved' : 'rejected';
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){
            if(!current||current.id!==request.id||!isManualCheckActionKind(current.actionKind)||['roll-requested','roll-result'].indexOf(current.status)<0)return;
            if(accepted&&current.status!=='roll-result')return;
            return Object.assign({},current,{status:finalStatus,stage:'resolved',resolvedAt:stamp,manualOutcome:true,notifyPlayer:notifyPlayer,finalOutcome:accepted?'success':'failure'});
          }).then(function(transaction){
            if(!transaction||!transaction.committed)throw roomError('Эта заявка уже завершена.','request-missing');
            var updates = {};
            updates.combatEvent = {id:'combat-intent-finish-'+request.id,kind:accepted?'combat-intent-applied':'combat-intent-dismissed',name:request.name||'Герой',portrait:request.portrait||'',text:(accepted?'ГМ принимает результат: ':'ГМ закрывает без эффекта: ')+request.text,success:request.result&&request.result.success,manualResolution:true,ts:stamp};
            if(notifyPlayer)updates['members/'+requestUid+'/messages/action-intent-'+stamp] = {id:'action-intent-'+stamp,uid:requestUid,kind:accepted?'action-approved':'action-rejected',name:request.name||member.name||'Герой',portrait:request.portrait||'',text:(accepted?'Успех · мастер принимает результат: ':'Провал · мастер отклоняет результат: ')+request.text,ts:stamp};
            updates.updatedAt = stamp;
            return firebase.update(roomRef(session.code), updates).then(function () { return refreshRoom(session.code).then(function () { return api.getSnapshot(); }); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','request-missing','roll-required'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveAction: function (requestUid, accepted, resolution) {
      requestUid = String(requestUid || '').slice(0, 128);
      resolution = resolution && typeof resolution === 'object' ? resolution : {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Решать заявки может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var member = room.members && room.members[requestUid];
          var request = member && member.actionRequest;
          var stagedAbilityCancellation=!accepted&&request&&request.actionKind==='ability'&&['ability-attack-ready','ability-attack-result','ability-damage-ready','ability-damage-result'].indexOf(String(request.status||''))>=0;
          if (!request || request.status !== 'pending' && !stagedAbilityCancellation) throw roomError('Эта заявка уже обработана.', 'request-missing');
          var resolvedAt = now(), messageId = 'action-result-' + resolvedAt;
          if (request.actionKind === 'combat-prepare' && request.preparedIntent) {
            var prepareAbort = '';
            return firebase.runTransaction(roomRef(session.code), function (current) {
              var currentMember = current && current.members && current.members[requestUid], currentRequest = currentMember && currentMember.actionRequest;
              if (!currentRequest || currentRequest.id !== request.id || currentRequest.status !== 'pending' || currentRequest.actionKind !== 'combat-prepare') { prepareAbort = 'request-missing'; return; }
              var combat = current && current.combat, order = combat && Array.isArray(combat.order) ? combat.order.slice() : [], entry = null;
              if (accepted) {
                if (!combat || !combat.active || !order.length) { prepareAbort = 'combat-missing'; return; }
                var preparedIntent = normalizePreparedReactionInput(currentRequest.preparedIntent), participantKey = String(currentRequest.preparedIntent.participantKey || '');
                var index = order.findIndex(function (item) { return item && ((participantKey && String(item.key || '') === participantKey) || (!participantKey && String(item.uid || '') === String(requestUid))); });
                var turnIndex = Math.max(0, Math.min(order.length - 1, Number(combat.turnIndex) || 0));
                if (index < 0) { prepareAbort = 'combat-participant-missing'; return; }
                if (index !== turnIndex) { prepareAbort = 'combat-not-turn'; return; }
                entry = combatEntryWithRoomStatuses(current, Object.assign({}, order[index]));
                var economy = Object.assign({long:1,short:1,reaction:1}, entry.economy || {}), restrictions = combatRestrictions(entry);
                if (entry.preparedReaction && entry.preparedReaction.text) { prepareAbort = 'combat-reaction-exists'; return; }
                if (restrictions.blocked.long) { prepareAbort = 'combat-status-blocked'; return; }
                if (Number(economy.long || 0) < 1) { prepareAbort = 'combat-action-spent'; return; }
                economy.long = Math.max(0, Number(economy.long || 0) - 1);
                if (restrictions.slowed) economy.short = 0;
                entry.economy = economy;
                entry.preparedReaction = Object.assign({}, preparedIntent, {
                  participantKey:String(entry.key || '').slice(0,160), preparedAt:resolvedAt,
                  round:Math.max(1, Number(combat.round) || 1), requestId:currentRequest.id
                });
                order[index] = entry; current.combat.order = order; current.combat.updatedAt = resolvedAt;
              }
              currentMember.actionRequest = Object.assign({}, currentRequest, {
                status:accepted ? 'approved' : 'rejected', stage:accepted ? 'prepared' : 'rejected', resolvedAt:resolvedAt,
                resolutionOperationId:'combat-prepare-' + currentRequest.id
              });
              currentMember.actionOperationIds = rememberActionOperation(currentMember.actionOperationIds, currentRequest.id, resolvedAt);
              currentMember.messages = Object.assign({}, currentMember.messages || {});
              currentMember.messages[messageId] = {
                id:messageId, uid:requestUid, kind:accepted ? 'action-approved' : 'action-rejected',
                name:currentRequest.name || currentMember.name || 'Герой', portrait:currentRequest.portrait || '',
                text:(accepted ? 'Мастер подтверждает подготовку: ' : 'Мастер отклоняет подготовку: ') + currentRequest.text, ts:resolvedAt
              };
              current.combatEvent = {
                id:'combat-prepare-' + currentRequest.id, kind:accepted ? 'combat-prepare-approved' : 'combat-prepare-rejected',
                name:currentRequest.name || entry && entry.name || 'Герой', portrait:currentRequest.portrait || entry && entry.portrait || '',
                text:(accepted ? 'Подготовлено: ' : 'Подготовка отклонена: ') + currentRequest.text,
                actionType:accepted ? 'long' : 'free', manualResolution:true,
                preparedReaction:accepted && entry ? entry.preparedReaction : currentRequest.preparedIntent, ts:resolvedAt
              };
              current.updatedAt = resolvedAt;
              return current;
            }).then(function (result) {
              if (!result || !result.committed) {
                var prepareMessages = {
                  'combat-missing':'Бой уже завершён.', 'combat-participant-missing':'Участник боя больше не найден.',
                  'combat-not-turn':'Ход уже перешёл к другому участнику.', 'combat-reaction-exists':'У героя уже есть подготовленное действие.',
                  'combat-status-blocked':'Текущее состояние запрещает долгое действие.', 'combat-action-spent':'Долгое действие уже израсходовано.'
                };
                throw roomError(prepareMessages[prepareAbort] || 'Эта заявка уже обработана.', prepareAbort || 'request-missing');
              }
              return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
            });
          }
          if (accepted && request.actionKind === 'combat-intent' && request.intent) {
            var intentAbort = '';
            return firebase.runTransaction(roomRef(session.code), function (current) {
              var currentMember = current && current.members && current.members[requestUid];
              var currentRequest = currentMember && currentMember.actionRequest;
              var combat = current && current.combat, order = combat && Array.isArray(combat.order) ? combat.order.slice() : [];
              if (!currentRequest || currentRequest.id !== request.id || currentRequest.status !== 'pending') { intentAbort = 'request-missing'; return; }
              if (!combat || !combat.active || !order.length) { intentAbort = 'combat-missing'; return; }
              var intent = currentRequest.intent || {}, index = order.findIndex(function (entry) {
                return entry && ((intent.participantKey && String(entry.key || '') === String(intent.participantKey)) || (!intent.participantKey && String(entry.uid || '') === String(requestUid)));
              });
              var turnIndex = Math.max(0, Math.min(order.length - 1, Number(combat.turnIndex) || 0));
              if (index < 0) { intentAbort = 'combat-participant-missing'; return; }
              if (index !== turnIndex) { intentAbort = 'combat-not-turn'; return; }
              var entry = combatEntryWithRoomStatuses(current, Object.assign({}, order[index]));
              var economy = Object.assign({long:1,short:1,reaction:1}, entry.economy || {}), restrictions = combatRestrictions(entry);
              if (restrictions.blocked.short) { intentAbort = 'combat-status-blocked'; return; }
              if (Number(economy.short || 0) < 1) { intentAbort = 'combat-action-spent'; return; }
              economy.short = Math.max(0, Number(economy.short || 0) - 1);
              if (restrictions.slowed) economy.long = 0;
              entry.economy = economy; order[index] = entry;
              current.combat.order = order; current.combat.updatedAt = resolvedAt;
              currentMember.actionRequest = Object.assign({}, currentRequest, {
                status:'approved', resolvedAt:resolvedAt, resolutionOperationId:'combat-intent-' + currentRequest.id
              });
              currentMember.messages = Object.assign({}, currentMember.messages || {});
              currentMember.messages[messageId] = {id:messageId,uid:requestUid,kind:'action-approved',name:currentRequest.name||currentMember.name||'Герой',portrait:currentRequest.portrait||'',text:'Мастер разрешает: '+currentRequest.text,ts:resolvedAt};
              current.combatEvent = {id:'combat-intent-'+currentRequest.id,kind:'combat-intent-approved',name:currentRequest.name||entry.name||'Герой',portrait:currentRequest.portrait||entry.portrait||'',text:'Разрешено короткое действие: '+currentRequest.text,actionType:'short',manualResolution:true,ts:resolvedAt};
              current.updatedAt = resolvedAt; return current;
            }).then(function (result) {
              if (!result || !result.committed) {
                var intentMessages = {'combat-missing':'Бой уже завершён.','combat-participant-missing':'Участник боя больше не найден.','combat-not-turn':'Ход уже перешёл к другому участнику.','combat-status-blocked':'Текущее состояние запрещает короткое действие.','combat-action-spent':'Короткое действие уже израсходовано.'};
                throw roomError(intentMessages[intentAbort] || 'Эта заявка уже обработана.', intentAbort || 'request-missing');
              }
              return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
            });
          }
          if(accepted&&request.actionKind==='ability-resource'&&request.resourceAdjustment){
            var adjustment=request.resourceAdjustment,resourceOperationId='ability-resource-'+request.id,resourceAbort='';
            return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid),function(current){
              var currentRequest=current&&current.actionRequest,character=current&&current.character;
              if(!currentRequest||currentRequest.id!==request.id||currentRequest.status!=='pending'||currentRequest.actionKind!=='ability-resource'){resourceAbort='request-missing';return;}
              if(!character){resourceAbort='character-missing';return;}
              var usageResult=applyAbilityUsageDomainOperation(character.abilityUsage,adjustment.resourceKey,{delta:adjustment.delta,max:adjustment.max,updatedAt:resolvedAt,updatedBy:user.uid});
              if(!usageResult.changed){resourceAbort='ability-resource-boundary';return;}
              character.abilityUsage=usageResult.usage;
              character.revision=Math.max(0,Number(character.revision)||0)+1;
              character.updatedAt=resolvedAt;character.updatedBy=user.uid;character.source='ability-resource-approved';character.syncOperationId=resourceOperationId;
              current.character=character;
              current.actionRequest=Object.assign({},currentRequest,{status:'approved',resolvedAt:resolvedAt,resolutionOperationId:resourceOperationId});
              current.actionOperationIds=rememberActionOperation(current.actionOperationIds,currentRequest.id,resolvedAt);
              current.messages=Object.assign({},current.messages||{});
              current.messages[messageId]={id:messageId,uid:requestUid,kind:'action-approved',name:request.name||current.name||'Герой',portrait:request.portrait||'',text:(adjustment.delta<0?'Мастер вернул заряд':'Мастер подтвердил расход заряда')+' «'+adjustment.name+'»: '+Math.max(0,usageResult.max-usageResult.used)+' из '+usageResult.max+' доступно.',ts:resolvedAt};
              return current;
            }).then(function(result){
              if(!result||!result.committed){
                if(resourceAbort==='character-missing')throw roomError('Лист игрока недоступен.','character-missing');
                if(resourceAbort==='ability-resource-boundary')throw roomError(adjustment.delta<0?'Все заряды уже доступны.':'Все заряды уже потрачены.','ability-resource-boundary');
                throw roomError('Эта заявка уже обработана.','request-missing');
              }
              return firebase.update(roomRef(session.code),{updatedAt:resolvedAt}).catch(function(){return null;}).then(function(){
                appendSyncEvent(result.snapshot&&result.snapshot.val&&result.snapshot.val().character||member.character,'master→room','ability-resource-approved','ack');
                return refreshRoom(session.code).then(function(){return api.getSnapshot();});
              });
            });
          }
          if(accepted&&request.actionKind==='spell-learning'&&request.learning&&request.learning.spellId){
            var learnedId=String(request.learning.spellId).slice(0,80),learnOperationId='spell-learning-'+resolvedAt+'-'+Math.random().toString(36).slice(2,7),learnAbort='';
            if(request.learning.plan&&request.learning.plan.check){
              return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(currentRequest){
                if(!currentRequest||currentRequest.id!==request.id||currentRequest.status!=='pending'){learnAbort='request-missing';return;}
                return Object.assign({},currentRequest,{status:'learning-roll-ready',stage:'waiting-learning-roll',approvedAt:resolvedAt,approvedBy:user.uid,learning:Object.assign({},currentRequest.learning||{},{breakConfirmedAt:currentRequest.learning&&currentRequest.learning.breakRequired?resolvedAt:null,breakConfirmedBy:currentRequest.learning&&currentRequest.learning.breakRequired?user.uid:''}),learningResult:null,failureRoll:null});
              }).then(function(result){
                if(!result||!result.committed)throw roomError('Эта заявка уже обработана.','request-missing');
                var updates={updatedAt:resolvedAt};updates['members/'+requestUid+'/messages/'+messageId]={id:messageId,uid:requestUid,kind:'action-approved',name:request.name||member.name||'Герой',portrait:request.portrait||'',text:'Мастер разрешает попытку изучения: '+String(request.learning.name||request.text||'заклинание')+'. Бросьте d20.',textUk:'Майстер дозволяє спробу вивчення: '+String(request.learning.nameUk||request.learning.name||request.text||'закляття')+'. Киньте d20.',ts:resolvedAt};
                return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
              });
            }
            return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid),function(current){
              var currentRequest=current&&current.actionRequest,character=current&&current.character;
              if(!currentRequest||currentRequest.id!==request.id||currentRequest.status!=='pending'){learnAbort='request-missing';return;}
              if(!character){learnAbort='character-missing';return;}
              var refs=Array.isArray(character.spellRefs)?character.spellRefs:[];
              if(!refs.some(function(id){return String(id)===learnedId;})){learnAbort='spell-learning-invalid';return;}
              character.spellsLearned=Object.assign({},character.spellsLearned||{});character.spellsLearned[learnedId]=true;
              character.revision=Math.max(0,Number(character.revision)||0)+1;
              character.updatedAt=resolvedAt;character.updatedBy=user.uid;character.source='spell-learning-approved';character.syncOperationId=learnOperationId;
              current.character=character;
              current.actionRequest=Object.assign({},currentRequest,{status:'approved',resolvedAt:resolvedAt});
              current.messages=Object.assign({},current.messages||{});
              current.messages[messageId]={id:messageId,uid:requestUid,kind:'action-approved',name:request.name||current.name||'Герой',portrait:request.portrait||'',text:'Мастер разрешает изучение: '+String(request.learning.name||request.text||'заклинание'),ts:resolvedAt};
              return current;
            }).then(function(result){
              if(!result||!result.committed){
                if(learnAbort==='character-missing')throw roomError('Лист игрока недоступен.','character-missing');
                if(learnAbort==='spell-learning-invalid')throw roomError('Заклинание больше не находится в книге героя.','spell-learning-invalid');
                throw roomError('Эта заявка уже обработана.','request-missing');
              }
              return firebase.update(roomRef(session.code),{updatedAt:resolvedAt}).catch(function(){return null;}).then(function(){
                appendSyncEvent(result.snapshot&&result.snapshot.val&&result.snapshot.val().character||member.character,'master→room','spell-learning-approved','ack');
                return refreshRoom(session.code).then(function(){return api.getSnapshot();});
              });
            });
          }
          if (accepted && request.actionKind === 'ability' && request.ability && request.ability.resourceKey && Number(request.ability.resourceMax) > 0) {
            var abilityKey=String(request.ability.resourceKey).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
            var abilityMax=Math.max(1,Math.min(99,Math.floor(Number(request.ability.resourceMax)||1)));
            var abortCode='',operationId='ability-approval-'+resolvedAt+'-'+Math.random().toString(36).slice(2,7);
            return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid),function(current){
              var currentRequest=current&&current.actionRequest;
              if(!current||!currentRequest||currentRequest.id!==request.id||currentRequest.status!=='pending'){abortCode='request-missing';return;}
              var character=current.character;if(!character){abortCode='character-missing';return;}
              var usageResult=applyAbilityUsageDomainOperation(character.abilityUsage,abilityKey,{delta:1,max:abilityMax,updatedAt:resolvedAt,updatedBy:user.uid});
              if(!usageResult.changed){abortCode='ability-exhausted';return;}
              character.abilityUsage=usageResult.usage;
              character.revision=Math.max(0,Number(character.revision)||0)+1;
              character.updatedAt=resolvedAt;character.updatedBy=user.uid;character.source='ability-approved';character.syncOperationId=operationId;
              current.character=character;
              current.actionRequest=Object.assign({},currentRequest,{status:'approved',resolvedAt:resolvedAt});
              current.actionOperationIds=rememberActionOperation(current.actionOperationIds,currentRequest.id,resolvedAt);
              current.messages=Object.assign({},current.messages||{});
              current.messages[messageId]={id:messageId,uid:requestUid,kind:'action-approved',name:request.name||current.name||'Герой',portrait:request.portrait||'',text:'Мастер разрешает: '+request.text,ts:resolvedAt};
              return current;
            }).then(function(result){
              if(!result||!result.committed){
                if(abortCode==='ability-exhausted')throw roomError('Все заряды этой способности уже потрачены.','ability-exhausted');
                if(abortCode==='character-missing')throw roomError('Лист игрока недоступен.','character-missing');
                throw roomError('Эта заявка уже обработана.','request-missing');
              }
              return firebase.update(roomRef(session.code),{updatedAt:resolvedAt}).catch(function(){return null;}).then(function(){
                appendSyncEvent(result.snapshot&&result.snapshot.val&&result.snapshot.val().character||member.character,'master→room','ability-approved','ack');
                return refreshRoom(session.code).then(function(){return api.getSnapshot();});
              });
            });
          }
          var updates = {};
          updates['members/' + requestUid + '/actionRequest/status'] = accepted ? 'approved' : 'rejected';
          if(stagedAbilityCancellation)updates['members/' + requestUid + '/actionRequest/stage']='cancelled';
          updates['members/' + requestUid + '/actionRequest/resolvedAt'] = resolvedAt;
          if (request.actionKind === 'ability') {
            updates['members/' + requestUid + '/actionOperationIds'] = rememberActionOperation(member.actionOperationIds,request.id,resolvedAt);
          }
          if (accepted && request.actionKind === 'combat-attack') {
            var acceptedCombatAttackMode=['advantage','disadvantage'].indexOf(resolution.mode) >= 0 ? resolution.mode : 'normal';
            updates['members/' + requestUid + '/actionRequest/details/mode'] = acceptedCombatAttackMode;
            updates['members/' + requestUid + '/actionRequest/rollMode'] = acceptedCombatAttackMode;
            updates['members/' + requestUid + '/actionRequest/details/rangeOverride'] = request.details && request.details.outOfRange === true && resolution.rangeOverride === true;
            var bonusDieSides=[4,6,8,10,12,20].indexOf(Number(resolution.bonusDieSides))>=0?Number(resolution.bonusDieSides):0;
            var bonusDiceCount=bonusDieSides?Math.max(0,Math.min(5,Math.floor(Number(resolution.bonusDiceCount)||0))):0;
            updates['members/' + requestUid + '/actionRequest/details/bonusDieSides'] = bonusDieSides;
            updates['members/' + requestUid + '/actionRequest/details/bonusDiceCount'] = bonusDiceCount;
          }
          updates['members/' + requestUid + '/messages/' + messageId] = {
            id: messageId, uid: requestUid, kind: accepted ? 'action-approved' : 'action-rejected',
            name: request.name || member.name || 'Герой', portrait: request.portrait || '',
            text: (accepted ? 'Мастер разрешает: ' : 'Мастер отклоняет: ') + request.text, ts: resolvedAt
          };
          updates.updatedAt = resolvedAt;
          return firebase.update(roomRef(session.code), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','request-missing','character-missing','ability-exhausted','spell-learning-invalid'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    acknowledgeAction: function (requestId) {
      requestId = String(requestId || '').slice(0, 160);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'player') return api.getSnapshot();
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var request = room.members && room.members[user.uid] && room.members[user.uid].actionRequest;
          if (!request || actionRequestAwaitsResolution(request) || (requestId && request.id !== requestId)) return api.getSnapshot();
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), { actionRequest: null }).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && error.code === 'room-not-found') throw error;
        throw friendlyFirebaseError(error);
      });
    },

    requestApprovedAttackRoll: function (requestId, simulatedPlayerUid) {
      requestId = String(requestId || '').slice(0, 160);
      simulatedPlayerUid = String(simulatedPlayerUid || '').slice(0, 128);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || (session.role !== 'player' && session.role !== 'master')) throw roomError('Бросок выполняет игрок.', 'player-only');
        var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;
        if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if(session.role==='master'&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var request=room.members&&room.members[requestUid]&&room.members[requestUid].actionRequest;
          if(!request||request.id!==requestId||request.status!=='approved'||request.actionKind!=='combat-attack')throw roomError('Разрешённая атака не найдена.','request-missing');
          var nextRequest=Object.assign({},request,{status:'roll-requested',rollRequestedAt:now(),rollError:null});
          return firebase.update(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid),{actionRequest:nextRequest}).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['player-only','master-only','room-not-found','request-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    requestApprovedDamageRoll: function (requestId, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,160);simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Выполнять броски могут только игроки.','player-only');
        var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if(session.role==='master'&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var request=room.members&&room.members[requestUid]&&room.members[requestUid].actionRequest;
          if(!request||request.id!==requestId||request.status!=='damage-requested'||request.actionKind!=='combat-attack')throw roomError('Ожидание урона не найдено.','request-missing');
          var damageRollStamp=now(),nextRequest=Object.assign({},request,{status:'damage-roll-requested',rollRequestedAt:damageRollStamp,damageRollRequestedAt:damageRollStamp,rollError:null});
          return firebase.update(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid),{actionRequest:nextRequest}).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['player-only','master-only','room-not-found','request-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    finishApprovedAttackRoll: function (requestUid, requestId, accepted, eventId, errorText, isHit, isCritical) {
      requestUid=String(requestUid||'').slice(0,128);requestId=String(requestId||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Завершить бросок может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var request=room.members&&room.members[requestUid]&&room.members[requestUid].actionRequest;
          if(!request||request.id!==requestId)return api.getSnapshot();
          var newStatus=accepted?(isHit?'damage-requested':'resolved'):'approved',finishedAt=accepted?now():null;
          var update={status:newStatus,resolvedAt:finishedAt,resultEventId:accepted?String(eventId||''):null,rollError:accepted?null:String(errorText||'Не удалось выполнить атаку').slice(0,180)};
          if(accepted&&isHit)update['details/critical']=!!isCritical;
          var roomUpdate={};Object.keys(update).forEach(function(key){roomUpdate['members/'+requestUid+'/actionRequest/'+key]=update[key];});
          var resultEvent=room.combatEvent&&String(room.combatEvent.id||'')===String(eventId||'')?room.combatEvent:null;
          if(accepted&&resultEvent){var contestMode=resultEvent.rollMode==='advantage'||resultEvent.rollMode==='disadvantage',resultDelay=resultEvent.critical===true||String(resultEvent.kind||'')==='combat-critical'?3300:(contestMode?3050:2750);roomUpdate['combatEvent/revealAt']=Math.max(Number(resultEvent.revealAt)||0,finishedAt+resultDelay);}
          return firebase.update(roomRef(session.code),roomUpdate).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    startCombat: function (sceneParticipants, heroOptions) {
      sceneParticipants = Array.isArray(sceneParticipants) ? sceneParticipants.slice(0, 40) : [];
      heroOptions = heroOptions && typeof heroOptions === 'object' ? heroOptions : {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Начать бой может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if (room.combat && room.combat.active) throw roomError('Бой уже идёт.', 'combat-active');
          var order = membersOf(room, 'player').filter(function (member) {
            return member.characterId && member.character && (!heroOptions[member.uid] || heroOptions[member.uid].selected !== false);
          }).map(function (member) {
            var option=heroOptions[member.uid]||{},initiativeLearningPenalty=(Array.isArray(member.character.spellLearningEffects)?member.character.spellLearningEffects:[]).reduce(function(sum,effect){return sum+(effect&&String(effect.kind||'')==='initiative-penalty'&&String(effect.until||'')==='rest'?combatNumber(effect.amount,0):0);},0),bonus = combatNumber(member.character.initiative,0)+initiativeLearningPenalty, mode=['advantage','disadvantage'].indexOf(option.mode)>=0?option.mode:'normal';
            var speed = Math.max(0, combatNumber(member.character.speed,7) || 7);
            var entry = { key:'member:'+member.uid, kind:'hero', uid:member.uid, name:member.character.name || member.name || 'Герой', portrait:member.character.portrait || '', roll:null, rolls:[], rollMode:mode, bonus:bonus, total:null, initiativeGroup:'hero:'+member.uid, hp:Math.max(0,combatNumber(member.character.hpCur,0)), hpMax:Math.max(0,combatNumber(member.character.hpMax,0)), tempHp:Math.max(0,combatNumber(member.character.tempHp,0)), ac:Math.max(0,combatNumber(member.character.ac,10)), stats:member.character.stats||{}, mastery:member.character.mastery||[], weaponProfiles:member.character.weaponProfiles||[], equipmentBonuses:member.character.equipmentBonuses||{}, spellLearningEffects:Array.isArray(member.character.spellLearningEffects)?member.character.spellLearningEffects:[], resistances:member.character.resistances||[], vulnerabilities:member.character.vulnerabilities||[], immunities:member.character.immunities||[], statuses:Array.isArray(member.character.statuses)?member.character.statuses:[], statusEffects:Array.isArray(member.character.statusEffects)?member.character.statusEffects:[], economy:{ long:1, short:1, reaction:1, movement:speed, movementMax:speed } };
            var restrictions = combatRestrictions(entry);
            entry.economy.long = restrictions.blocked.long ? 0 : 1;
            entry.economy.short = restrictions.blocked.short ? 0 : 1;
            entry.economy.reaction = restrictions.blocked.reaction ? 0 : 1;
            entry.economy.movement = combatTurnMovement(entry);
            return entry;
          });
          sceneParticipants.forEach(function (participant, index) {
            if (!participant || !participant.tokenId) return;
            var name = String(participant.name || 'Существо').trim().slice(0, 80) || 'Существо';
            var bonus = Math.max(-20, Math.min(20, Number(participant.bonus) || 0));
            var mode=['advantage','disadvantage'].indexOf(participant.mode)>=0?participant.mode:'normal';
            var portrait = String(participant.portrait || '');
            if (/^data:/i.test(portrait) && portrait.length > 16000) portrait = '';
            var participantKind=participant.kind==='hero'?'hero':(participant.kind === 'ally' ? 'ally' : (participant.kind === 'npc' ? 'npc' : 'enemy'));
            var participantSpeed=Math.max(0,combatNumber(participant.speed,7)||7);
            order.push({
              key:'token:'+String(participant.tokenId).slice(0, 120), kind:participantKind, uid:'',
              tokenId:String(participant.tokenId).slice(0, 120), name:name, portrait:portrait.slice(0, 16000),
              sourceRef:participant.sourceRef&&['npc','beast'].indexOf(participant.sourceRef.type)>=0?{type:participant.sourceRef.type,id:String(participant.sourceRef.id||'').slice(0,120)}:null,
              level:Math.max(1,Math.min(99,combatNumber(participant.level,1)||1)),
              roll:null, rolls:[], rollMode:mode, bonus:bonus, total:null, initiativeGroup:String(participantKind==='hero'?('hero-token:'+participant.tokenId):(participant.group||participant.name||('group-'+index))).trim().slice(0,80), hp:participant.hp == null ? null : Math.max(0,combatNumber(participant.hp,0)),
              hpMax:participant.hpMax == null ? null : Math.max(0,combatNumber(participant.hpMax,0)), orderHint:index,
              tempHp:Math.min(Math.floor(Math.max(0,combatNumber(participant.hpMax,0))*0.5),Math.max(0,combatNumber(participant.tempHp,0))),
              ac:Math.max(0,combatNumber(participant.ac,10)),stats:participant.stats||{},mastery:participant.mastery||[],weaponProfiles:Array.isArray(participant.weaponProfiles)?participant.weaponProfiles.slice(0,12):[],inventoryItems:sessionInventoryItems(participant.inventoryItems,40),equipmentBonuses:participant.equipmentBonuses||{},resistances:participant.resistances||[],vulnerabilities:participant.vulnerabilities||[],immunities:participant.immunities||[],
              statuses:Array.isArray(participant.statuses) ? participant.statuses.slice(0, 23) : [],
              statusEffects:Array.isArray(participant.statusEffects) ? participant.statusEffects.slice(0, 40) : [],
              economy:{ long:1, short:1, reaction:1, movement:participantSpeed, movementMax:participantSpeed }
            });
          });
          order.forEach(function (entry) {
            var restrictions = combatRestrictions(entry);
            entry.economy.long = restrictions.blocked.long ? 0 : 1;
            entry.economy.short = restrictions.blocked.short ? 0 : 1;
            entry.economy.reaction = restrictions.blocked.reaction ? 0 : 1;
            entry.economy.movement = combatTurnMovement(entry);
          });
          if (!order.length) throw roomError('В комнате пока нет героев.', 'combat-empty');
          var stamp = now(), startUpdates = {};
          startUpdates.combat={ active:false, phase:'initiative', round:0, turnIndex:0, order:order, startedAt:stamp, updatedAt:stamp };
          startUpdates.combatEvent={ id:'initiative-start-'+stamp, kind:'combat', name:'Мир Зарготы', text:'Бросьте инициативу!', ts:stamp };
          startUpdates.updatedAt=stamp;
          return firebase.update(roomRef(session.code), startUpdates).then(function () { return refreshRoom(session.code).then(function () { return api.getSnapshot(); }); });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','combat-active','combat-empty'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    // Add a published, source-linked scene token without rebuilding the
    // initiative list. The newcomer is appended, so the current actor and all
    // already rolled initiative values stay untouched.
    addCombatParticipant: function (token) {
      token = token || {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Добавлять участников боя может только мастер.', 'master-only');
        if (!token.id) throw roomError('У жетона отсутствует идентификатор.', 'scene-token-invalid');
        return readRoom(session.code).then(function (preflightRoom) {
          if (!preflightRoom) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (preflightRoom.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          return prepareSceneMedia({ tokens:[token] }).then(function (preparedScene) {
          var cleanToken = sanitizeScene({ tokens:preparedScene.tokens }).tokens[0];
          if (!cleanToken || cleanToken.type !== 'custom') throw roomError('В бой можно добавить только жетон существа.', 'scene-token-invalid');
          if (!cleanToken.sourceRef || !cleanToken.sourceRef.id || !(Number(cleanToken.hpMax) > 0)) throw roomError('Сначала свяжите жетон с Бестиарием или Реестром НПС.', 'combat-participant-source-required');
          var tokenId = String(cleanToken.id), stamp = now(), preflightCombat = preflightRoom.combat,
              preflightOrder = preflightCombat && Array.isArray(preflightCombat.order) ? preflightCombat.order : [];
          if (!preflightCombat || !preflightCombat.active || preflightCombat.phase !== 'active' || !preflightOrder.length) throw roomError('Сейчас нет активного боя.', 'combat-missing');
          if (preflightOrder.some(function (entry) { return entry && String(entry.tokenId || '') === tokenId; })) throw roomError('Этот жетон уже участвует в бою.', 'combat-participant-exists');
          var battleStamp = Math.max(1, Number(preflightCombat.startedAt || preflightCombat.battleStartedAt) || 1);
          var claimKey = (battleStamp+'-'+tokenId).replace(/[.#$\[\]/]/g, '_').slice(0, 180);
          var claimPath = 'rooms/'+session.code+'/combatJoinClaims/'+claimKey;
          return firebase.runTransaction(firebase.ref(db, claimPath), function (current) {
            if (current) return;
            return { id:claimKey, tokenId:tokenId.slice(0, 120), battleStartedAt:battleStamp, status:'claimed', createdAt:stamp, createdBy:user.uid };
          }).then(function (claimResult) {
            if (!claimResult || !claimResult.committed) throw roomError('Этот жетон уже добавляется или участвует в бою.', 'combat-participant-exists');
            return readRoom(session.code);
          }).then(function (room) {
            if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
            var combat = room.combat, order = combat && Array.isArray(combat.order) ? combat.order.slice() : [];
            if (!combat || !combat.active || combat.phase !== 'active' || !order.length) throw roomError('Сейчас нет активного боя.', 'combat-missing');
            if (Math.max(1, Number(combat.startedAt || combat.battleStartedAt) || 1) !== battleStamp) throw roomError('Бой уже сменился.', 'combat-missing');
            if (order.some(function (entry) { return entry && String(entry.tokenId || '') === tokenId; })) throw roomError('Этот жетон уже участвует в бою.', 'combat-participant-exists');
            var sceneTokens = room.scene && Array.isArray(room.scene.tokens) ? room.scene.tokens.slice(0, 60) : null;
            if (!sceneTokens) throw roomError('Сначала покажите сцену игрокам.', 'scene-missing');
            var sceneIndex = sceneTokens.findIndex(function (item) { return item && String(item.id) === tokenId; });
            if (sceneIndex >= 0) sceneTokens[sceneIndex] = cleanToken;
            else if (sceneTokens.length >= 60) throw roomError('На опубликованной сцене достигнут лимит жетонов.', 'scene-token-limit');
            else sceneTokens.push(cleanToken);
            var speed = Math.max(0, combatNumber(cleanToken.speed, 7) || 7);
            var entry = {
              key:'token:'+tokenId.slice(0, 120), tokenId:tokenId.slice(0, 120), uid:'',
              kind:cleanToken.disposition === 'ally' ? 'ally' : (cleanToken.disposition === 'npc' ? 'npc' : 'enemy'),
              name:String(cleanToken.name || 'Существо').trim().slice(0, 80) || 'Существо', portrait:String(cleanToken.image || '').slice(0, 16000),
              sourceRef:{ type:cleanToken.sourceRef.type, id:String(cleanToken.sourceRef.id).slice(0, 120) },
              level:Math.max(1, Math.min(99, combatNumber(cleanToken.level, 1) || 1)),
              roll:null, rolls:[], rollMode:'normal', bonus:Math.max(-20, Math.min(20, combatNumber(cleanToken.initiative, 0))), total:null,
              initiativeGroup:String(cleanToken.sourceRef.type+':'+cleanToken.sourceRef.id).slice(0, 80), orderHint:order.length,
              hp:Math.max(0, combatNumber(cleanToken.hp, cleanToken.hpMax)), hpMax:Math.max(1, combatNumber(cleanToken.hpMax, 1)),
              tempHp:Math.min(Math.floor(Math.max(1, combatNumber(cleanToken.hpMax, 1))*.5), Math.max(0, combatNumber(cleanToken.tempHp, 0))),
              ac:Math.max(0, combatNumber(cleanToken.ac, 10)), stats:cleanToken.stats || {}, mastery:cleanToken.mastery || [],
              weaponProfiles:Array.isArray(cleanToken.weaponProfiles) ? cleanToken.weaponProfiles.slice(0, 12) : [],
              inventoryItems:sessionInventoryItems(cleanToken.inventoryItems,40), equipmentBonuses:cleanToken.equipmentBonuses || {},
              resistances:cleanToken.resistances || [], vulnerabilities:cleanToken.vulnerabilities || [], immunities:cleanToken.immunities || [],
              statuses:Array.isArray(cleanToken.statuses) ? cleanToken.statuses.slice(0, 23) : [],
              statusEffects:Array.isArray(cleanToken.statusEffects) ? cleanToken.statusEffects.slice(0, 40) : [],
              economy:{ long:1, short:1, reaction:1, movement:speed, movementMax:speed },
              joinedRound:Math.max(1, Number(combat.round) || 1), joinedAt:stamp
            };
            var restrictions = combatRestrictions(entry);
            entry.economy.long = restrictions.blocked.long ? 0 : 1;
            entry.economy.short = restrictions.blocked.short ? 0 : 1;
            entry.economy.reaction = restrictions.blocked.reaction ? 0 : 1;
            entry.economy.movement = combatTurnMovement(entry);
            order.push(entry);
            var updates = {};
            updates['scene/tokens'] = sceneTokens;
            updates['scene/revision'] = stamp;
            updates['scene/publishedAt'] = firebase.serverTimestamp();
            updates['combat/order'] = order;
            updates['combat/updatedAt'] = stamp;
            updates['combatJoinClaims/'+claimKey+'/status'] = 'applied';
            updates['combatJoinClaims/'+claimKey+'/appliedAt'] = stamp;
            updates.combatEvent = { id:'combat-join-'+stamp+'-'+Math.random().toString(36).slice(2, 8), kind:'combat', name:entry.name, portrait:entry.portrait, targetKey:entry.key, text:'Вступает в бой в конце текущей очереди.', ts:stamp };
            updates.updatedAt = stamp;
            return firebase.update(roomRef(session.code), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
          });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','combat-missing','scene-missing','scene-token-invalid','scene-token-limit','scene-too-large','combat-participant-source-required','combat-participant-exists'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    rollInitiative: function (groupKey) {
      return ensureReady().then(function (user) {
        var session=readSession();if(!session)throw roomError('Сессия не найдена.','session-missing');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order:[];
          if(!combat||combat.phase!=='initiative'||combat.active)throw roomError('Сбор инициативы уже завершён.','initiative-closed');
          var targets=[];
          if(session.role==='master'){
            var requested=String(groupKey||'');
            targets=order.map(function(entry,index){return{entry:entry,index:index};}).filter(function(row){return !row.entry.uid&&String(row.entry.initiativeGroup||row.entry.key)===requested;});
          }else targets=order.map(function(entry,index){return{entry:entry,index:index};}).filter(function(row){return row.entry.uid===user.uid;});
          if(!targets.length)throw roomError('Участник инициативы не найден.','initiative-missing');
          if(targets.every(function(row){return row.entry.total!=null;}))return api.getSnapshot();
          var mode=targets[0].entry.rollMode||'normal',first=Math.floor(Math.random()*20)+1,second=mode==='normal'?null:Math.floor(Math.random()*20)+1;
          var kept=second==null?first:(mode==='advantage'?Math.max(first,second):Math.min(first,second)),stamp=now(),updates={};
          targets.forEach(function(row){
            updates['combat/order/'+row.index+'/roll']=kept;
            updates['combat/order/'+row.index+'/rolls']=second==null?[first]:[first,second];
            updates['combat/order/'+row.index+'/total']=kept===1?1:kept+Number(row.entry.bonus||0);
            updates['combat/order/'+row.index+'/rolledAt']=stamp;
          });
          if(session.role==='master'){
            updates['combat/updatedAt']=stamp;
            updates.combatEvent={id:'initiative-roll-'+stamp,kind:'combat',name:targets[0].entry.name||'Участник',portrait:targets[0].entry.portrait||'',text:'Бросает инициативу.',ts:stamp};
          }
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['session-missing','room-not-found','initiative-closed','initiative-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    beginCombatTurns: function () {
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Начать бой может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||combat.phase!=='initiative'||combat.active)throw roomError('Инициатива уже завершена.','initiative-closed');
          if(!order.length||order.some(function(entry){return entry.total==null;}))throw roomError('Ещё не все участники бросили инициативу.','initiative-pending');
          order.sort(function(a,b){return Number(b.total)-Number(a.total)||Number(b.bonus)-Number(a.bonus)||Number(a.orderHint||0)-Number(b.orderHint||0)||String(a.name||'').localeCompare(String(b.name||''),'ru');});
          var opening=order[0],openingBeforeHp=opening.hp,openingBeforeTempHp=opening.tempHp,openingBeforeStatuses=(opening.statuses||[]).slice(),openingBeforeStatusEffects=(opening.statusEffects||[]).slice(),tick=statusTurnTick(opening),stamp=now();opening.hp=tick.hp;opening.tempHp=tick.tempHp;opening.statuses=tick.statuses;opening.statusEffects=tick.statusEffects;opening=combatReconcileStatusHpMax(opening);syncCombatZeroHp(opening,openingBeforeHp,'status-turn',stamp);order[0]=opening;
          var updates={combat:{active:true,phase:'active',round:1,turnIndex:0,order:order,startedAt:combat.startedAt||stamp,battleStartedAt:stamp,updatedAt:stamp},combatEvent:{id:'combat-start-'+stamp,kind:'combat',name:'Мир Зарготы',text:'Бой! Ход: '+(opening.name||'участник')+'.'+(tick.changes.length?' '+tick.changes.join('; '):''),ts:stamp},updatedAt:stamp};
          if(tick.impacts.length||tick.removedStatuses.length)Object.assign(updates.combatEvent,{targetKey:opening.key,statusTicks:tick.impacts,statusRemoved:tick.removedStatuses,beforeHp:openingBeforeHp,beforeTempHp:openingBeforeTempHp,beforeStatuses:openingBeforeStatuses,beforeStatusEffects:openingBeforeStatusEffects,revealAt:stamp+500});
          queueCombatEntryState(room,updates,opening,true);
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','initiative-closed','initiative-pending'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    advanceCombat: function (operation) {
      operation=operation&&typeof operation==='object'?operation:{};
      var suppliedOperationId=String(operation.operationId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сессия не найдена.', 'session-missing');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var stamp=now(),operationId=suppliedOperationId||('combat-turn-'+stamp+'-'+Math.random().toString(36).slice(2,8));
          var combat = room.combat, turnOperation=beginCombatTurnOperation(combat,operationId,stamp,user.uid);
          if(turnOperation.duplicate){currentRoom=room;emit();return api.getSnapshot();}
          combat=turnOperation.combat;
          var order = combat && Array.isArray(combat.order) ? combat.order : [];
          if (!combat || !combat.active || !order.length) throw roomError('Сейчас нет активного боя.', 'combat-missing');
          var previous = Math.max(0, Math.min(order.length - 1, Number(combat.turnIndex) || 0));
          var activeEntry = order[previous];
          if (session.role !== 'master' && !combatEntryControlledByUid(activeEntry,user.uid)) throw roomError('Сейчас не ваш ход.', 'turn-owner-only');
          if (session.role === 'master' && room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          if(order.some(function(entry){return entry&&entry.uid&&entry.zeroHp&&entry.zeroHp.state==='awaiting-gm';}))throw roomError('Сначала определите судьбу поверженного героя.','fate-decision-required',null,'Спочатку визначте долю переможеного героя.');
          if(Object.keys(room.members||{}).some(function(uid){var reaction=room.members[uid]&&room.members[uid].reactionRequest;return reaction&&reaction.status==='pending'&&reaction.sourceKind==='automated-ability-reaction';}))throw roomError('Сначала игрок должен принять или пропустить автоматическую реакцию.','reaction-decision-required',null,'Спочатку гравець має прийняти або пропустити автоматичну реакцію.');
          var activeZeroHp=activeEntry&&Math.max(0,combatNumber(activeEntry.hp,0))<=0?combatZeroHpState(activeEntry.zeroHp,activeEntry.key,stamp):null;
          if(!combatParticipantSkipsRound(activeEntry)&&activeZeroHp&&activeZeroHp.pending&&activeZeroHp.lastRollRound!==Math.max(1,Number(combat.round)||1))throw roomError('Сначала выполните ручной бросок борьбы за жизнь.','death-save-required');
          var masterAdvance=session.role==='master',nextState=combatNextRoundState(order,previous,combat.round,masterAdvance),next=nextState.index;
          if(next<0)throw roomError('В раунде не осталось активных участников. Верните хотя бы одного через шестерёнку над портретом.','combat-no-active-participants');
          var startsNewRound=nextState.startsNewRound;
          var round=nextState.round,updates={},phaseNotes=[],phaseNotesUk=[];
          order = order.map(function (entry) { return Object.assign({}, entry); });
          var ending = order[previous], expiry = expireTurnStatuses(ending);
          ending.statusEffects = expiry.effects;
          ending.statuses = expiry.statuses;
          ending.hpMax = expiry.hpMax;
          ending.statusBaseHpMax = expiry.statusBaseHpMax;
          if (expiry.expired.length) {
            phaseNotes.push('Истекло: ' + expiry.expired.map(function (effect) { return effect.label || effect.value || effect.statusKey; }).join(', '));
            phaseNotesUk.push('Завершилося: ' + expiry.expired.map(function (effect) { return effect.labelUk || effect.label || effect.value || effect.statusKey; }).join(', '));
          }
          order[previous] = ending;
          order = order.map(function (entry, index) {
            if (entry && entry.uid && room.members && room.members[entry.uid] && room.members[entry.uid].character) {
              var memberCharacter = room.members[entry.uid].character;
              if (index !== previous) entry = Object.assign({}, entry, {
                statuses:Array.isArray(memberCharacter.statuses) ? memberCharacter.statuses : [],
                statusEffects:Array.isArray(memberCharacter.statusEffects) ? memberCharacter.statusEffects : []
              });
            }
            var economy = Object.assign({ long:1, short:1, reaction:1, movement:7, movementMax:7 }, entry.economy || {});
            var updated = Object.assign({}, entry, { economy:economy }), restrictions = combatRestrictions(updated);
            if (index === next) {
              economy.long = restrictions.blocked.long ? 0 : 1;
              economy.short = restrictions.blocked.short ? 0 : 1;
              economy.movement = combatTurnMovement(updated);
              var longDebt=updated.longActionDebt&&typeof updated.longActionDebt==='object'?updated.longActionDebt:null,longDebtCount=Math.max(0,Number(longDebt&&longDebt.count)||0);
              if(longDebtCount>0){economy.long=0;updated.longActionDebt=longDebtCount>1?Object.assign({},longDebt,{count:longDebtCount-1}):null;phaseNotes.push('«'+String(longDebt.sourceName||'Способность')+'» лишает основного действия на этот ход');phaseNotesUk.push('«'+String(longDebt.sourceNameUk||longDebt.sourceName||'Здібність')+'» позбавляє основної дії на цей хід');}
            }
            if (startsNewRound) economy.reaction = restrictions.blocked.reaction ? 0 : 1;
            return updated;
          });
          var current = order[next], currentBeforeHp=current.hp, currentBeforeTempHp=current.tempHp, currentBeforeStatuses=(current.statuses||[]).slice(), currentBeforeStatusEffects=(current.statusEffects||[]).slice(), tick = statusTurnTick(current);
          current.hp = tick.hp;
          current.tempHp = tick.tempHp;
          current.statuses = tick.statuses;
          current.statusEffects = tick.statusEffects;
          current = combatReconcileStatusHpMax(current);
          syncCombatZeroHp(current,currentBeforeHp,'status-turn',stamp);
          order[next] = current;
          order.forEach(function(entry){
            var concentrationSource=String(entry&&entry.concentration&&entry.concentration.sourceId||'');
            if(concentrationSource&&!order.some(function(target){return combatStatusEffects(target).some(function(effect){return effect&&String(effect.sourceId||'')===concentrationSource;});}))entry.concentration=null;
          });
          if (tick.changes.length) phaseNotes.push(tick.changes.join('; '));
          // A player may advance the shared combat cursor, but must never be
          // forced to write master-owned scene tokens or another member's
          // character in the same atomic update. Firebase rejects the whole
          // update when even one of those paths is forbidden.
          var expiredSummons=masterAdvance?order.filter(function(entry){return entry&&Number(entry.summonExpiresRound)>0&&Number(entry.summonExpiresRound)<=round;}):[],expiredTokenIds=expiredSummons.map(function(entry){return String(entry.tokenId||'');}).filter(Boolean);
          if(expiredSummons.length){
            var expiredKeys=expiredSummons.map(function(entry){return String(entry.key||'');}),turnTokenStates={};
            [ending,current].forEach(function(entry){if(entry&&expiredKeys.indexOf(String(entry.key||''))<0&&entry.tokenId)turnTokenStates[String(entry.tokenId)]=entry;});
            function pruneAndSyncSummonTokens(tokens){return (Array.isArray(tokens)?tokens:[]).filter(function(token){return token&&expiredTokenIds.indexOf(String(token.id||''))<0;}).map(function(token){var entry=turnTokenStates[String(token.id||'')];if(!entry)return token;return Object.assign({},token,{statuses:Array.isArray(entry.statuses)?entry.statuses:[],statusEffects:Array.isArray(entry.statusEffects)?entry.statusEffects:[],zeroHp:entry.zeroHp||null,hp:Math.max(0,combatNumber(entry.hp,0)),tempHp:Math.max(0,combatNumber(entry.tempHp,0)),hpMax:Math.max(0,combatNumber(entry.hpMax,0)),statusBaseHpMax:Math.max(0,combatNumber(entry.statusBaseHpMax,0))||null});});}
            updates['scene/tokens']=pruneAndSyncSummonTokens(room.scene&&room.scene.tokens);updates['scene/revision']=stamp;
            Object.keys(room.zones||{}).forEach(function(zoneId){updates['zones/'+zoneId+'/tokens']=pruneAndSyncSummonTokens(room.zones[zoneId]&&room.zones[zoneId].tokens);});
            order=order.filter(function(entry){return expiredKeys.indexOf(String(entry&&entry.key||''))<0;});
            next=order.findIndex(function(entry){return entry&&String(entry.key||'')===String(current.key||'');});
            if(next<0)throw roomError('После завершения призыва в раунде не осталось активных участников.','combat-no-active-participants',null,'Після завершення заклику в раунді не залишилося активних учасників.');
            phaseNotes.push('Призванная нежить исчезла: '+expiredSummons.map(function(entry){return entry.name||'нежить';}).join(', '));
            phaseNotesUk.push('Прикликана нежить зникла: '+expiredSummons.map(function(entry){return entry.nameUk||entry.name||'нежить';}).join(', '));
          }
          if(expiredSummons.indexOf(ending)<0)queueCombatEntryState(room,updates,ending,true,{
            writeMember:masterAdvance||String(ending.uid||'')===String(user.uid),
            writeScene:!expiredSummons.length&&(masterAdvance||String(ending.uid||'')===String(user.uid))
          });
          queueCombatEntryState(room,updates,current,true,{
            writeMember:masterAdvance||String(current.uid||'')===String(user.uid),
            writeScene:!expiredSummons.length&&(masterAdvance||String(current.uid||'')===String(user.uid))
          });
          updates['combat/turnIndex']=next;updates['combat/round']=round;updates['combat/order']=order;updates['combat/updatedAt']=stamp;
          updates['combat/appliedTurnOperationIds']=combat.appliedTurnOperationIds;
          updates['combat/lastTurnOperation']=Object.assign({},combat.lastTurnOperation,{toRound:round,toTurn:next});
          updates.combatEvent={ id:'combat-turn-'+operationId, kind:'combat', name:'Мир Зарготы', text:'Ход: '+(current.name || 'участник')+'. Раунд '+round+'.'+(phaseNotes.length?' '+phaseNotes.join(' · '):''), textUk:'Хід: '+(current.nameUk||current.name||'учасник')+'. Раунд '+round+'.'+(phaseNotesUk.length?' '+phaseNotesUk.join(' · '):''), ts:stamp };
          if(tick.impacts.length||tick.removedStatuses.length)Object.assign(updates.combatEvent,{targetKey:current.key,statusTicks:tick.impacts,statusRemoved:tick.removedStatuses,beforeHp:currentBeforeHp,beforeTempHp:currentBeforeTempHp,beforeStatuses:currentBeforeStatuses,beforeStatusEffects:currentBeforeStatusEffects,revealAt:stamp+500});
          updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code), updates).then(function () { return refreshRoom(session.code).then(function () { return api.getSnapshot(); }); });
        });
      }).catch(function (error) {
        if (error && ['session-missing','master-only','room-not-found','combat-missing','turn-owner-only','fate-decision-required','reaction-decision-required','death-save-required','combat-no-active-participants'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    setCombatParticipantSkipped: function (participantKey, skipped) {
      participantKey=String(participantKey||'').slice(0,160);skipped=skipped===true;
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Пропуск участников настраивает только гейм-мастер.','master-only');
        var abortCode='';return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}
          if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order:[];
          if(!combat||!combat.active){abortCode='combat-missing';return;}
          var index=order.findIndex(function(entry){return entry&&String(entry.key||'')===participantKey;});
          if(index<0){abortCode='combat-participant-missing';return;}
          var stamp=now(),entry=Object.assign({},order[index]);entry.skipRounds=skipped;entry.deadRoundOverride=combatParticipantNeedsRoundOverride(entry)?!skipped:false;entry.skipRoundsUpdatedAt=stamp;entry.skipRoundsUpdatedBy=user.uid;order[index]=entry;combat.order=order;combat.updatedAt=stamp;room.updatedAt=stamp;return room;
        }).then(function(result){
          if(!result||!result.committed){var messages={'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Сейчас нет активного боя.','combat-participant-missing':'Участник больше не находится в инициативе.'};throw roomError(messages[abortCode]||'Не удалось изменить участие в раунде.',abortCode||'combat-participant-missing');}
          return refreshRoom(session.code).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-missing','combat-participant-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    rollDeathSave: function (participantKey) {
      participantKey=String(participantKey||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session)throw roomError('Сначала войдите в комнату.','room-required');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length)throw roomError('Сейчас нет активного боя.','combat-missing');
          var turnIndex=Math.max(0,Math.min(order.length-1,Number(combat.turnIndex)||0)),index=-1;
          if(session.role==='master'){
            if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
            index=participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):turnIndex;
          }else index=order.findIndex(function(entry){return entry&&entry.uid===user.uid;});
          if(index<0||!order[index])throw roomError('Участник боя не найден.','combat-participant-missing');
          if(index!==turnIndex)throw roomError('Борьба за жизнь выполняется только в ход персонажа.','combat-not-turn');
          var entry=combatEntryWithRoomStatuses(room,Object.assign({},order[index]));
          if(!entry.uid)throw roomError('Судьбу существа при 0 HP определяет мастер без бросков борьбы за жизнь.','death-save-creature');
          if(Math.max(0,combatNumber(entry.hp,0))>0)throw roomError('Бросок борьбы за жизнь нужен только при 0 HP.','death-save-not-required');
          var round=Math.max(1,Math.floor(Number(combat.round)||1)),previous=combatZeroHpState(entry.zeroHp,entry.key,now());
          if(!previous.pending||previous.state!=='death-saves')throw roomError(previous.state==='dead'?'Персонаж уже погиб.':previous.state==='awaiting-gm'?'Судьба персонажа уже ожидает решения мастера.':'Персонаж уже стабилизирован.','death-save-complete');
          if(previous.lastRollRound===round)throw roomError('В этом раунде бросок уже выполнен.','death-save-already-rolled');
          var forcedCoin=previous.forcedNextCoin,roll=forcedCoin==='life'?2:forcedCoin==='death'?1:rollDie(2),stamp=now(),nextState=resolveDeathSaveState(previous,roll,round,stamp);
          entry.zeroHp=nextState;order[index]=entry;
          var success=nextState.lastOutcome==='success'||nextState.lastOutcome==='critical-success';
          var resultLabel=nextState.state==='stabilized'?'стабилизация':nextState.state==='awaiting-gm'?'решение мастера':success?'успех':'провал';
          var updates={
            'combat/order':order,
            'combat/updatedAt':stamp,
            combatEvent:{
              id:'death-save-'+stamp+'-'+Math.random(),
              kind:nextState.state==='stabilized'?'combat-stabilized':'death-save',
              name:entry.name||'Участник',
              portrait:entry.portrait||'',
              text:'Борьба за жизнь: монета показывает '+(success?'Жизнь':'Гибель')+' — '+resultLabel+'. Успехи '+nextState.successes+'/4, провалы '+nextState.failures+'/4.',
              targetKey:entry.key||'',
              roll:roll,
              total:roll,
              outcome:nextState.lastOutcome,
              coin:success?'life':'death',
              successes:nextState.successes,
              failures:nextState.failures,
              deathState:nextState.state,
              unconsciousHours:nextState.unconsciousHours||0,
              forcedByGm:!!forcedCoin,
              beforeDeathState:previous.state,
              beforeSuccesses:previous.successes,
              beforeFailures:previous.failures,
              beforeLastRoll:previous.lastRoll,
              beforeLastRollRound:previous.lastRollRound,
              beforeLastOutcome:previous.lastOutcome,
              ts:stamp,
              revealAt:stamp+1450
            },
            updatedAt:stamp
          };
          if(entry.uid&&room.members&&room.members[entry.uid]){
            updates['members/'+entry.uid+'/character/deathSaves']=nextState;
            updates['members/'+entry.uid+'/character/revision']=firebase.increment(1);
            updates['members/'+entry.uid+'/character/updatedAt']=stamp;
            updates['members/'+entry.uid+'/character/updatedBy']=user.uid;
            updates['members/'+entry.uid+'/character/source']='death-save';
            updates['members/'+entry.uid+'/character/syncOperationId']='death-save-'+stamp;
          }
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){
        if(error&&['room-required','room-not-found','master-only','combat-missing','combat-participant-missing','combat-not-turn','death-save-creature','death-save-not-required','death-save-complete','death-save-already-rolled'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmSetNextDeathCoin: function (participantKey, coin) {
      participantKey=String(participantKey||'').slice(0,160);coin=String(coin||'');
      if(['','life','death'].indexOf(coin)<0)return Promise.reject(roomError('Неизвестная сторона монеты.','death-coin-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Тайный исход монеты доступен только мастеру.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[],index=order.findIndex(function(entry){return entry&&entry.key===participantKey;});
          if(index<0)throw roomError('Участник боя не найден.','combat-participant-missing');
          var entry=Object.assign({},order[index]),zeroHp=combatZeroHpState(entry.zeroHp,entry.key,now());
          if(Math.max(0,combatNumber(entry.hp,0))>0||zeroHp.state!=='death-saves')throw roomError('Настройка доступна только для следующего броска поверженного героя.','death-save-not-required');
          zeroHp.forcedNextCoin=coin;zeroHp.updatedAt=now();entry.zeroHp=zeroHp;order[index]=entry;
          return firebase.update(roomRef(session.code),{'combat/order':order,'combat/updatedAt':now(),updatedAt:now()}).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-participant-missing','death-save-not-required','death-coin-invalid'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    gmResolveDeathOutcome: function (participantKey, outcome, details) {
      participantKey=String(participantKey||'').slice(0,160);outcome=String(outcome||'');details=details&&typeof details==='object'?details:{};
      if(['death','instant-death','injury-unconscious','creature-spared','creature-death'].indexOf(outcome)<0)return Promise.reject(roomError('Выберите итог борьбы за жизнь.','death-outcome-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Финальный исход определяет только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[],index=order.findIndex(function(entry){return entry&&entry.key===participantKey;});
          if(index<0)throw roomError('Участник боя не найден.','combat-participant-missing');
          var entry=Object.assign({},order[index]),zeroHp=combatZeroHpState(entry.zeroHp,entry.key,now());
          if(zeroHp.state!=='awaiting-gm')throw roomError('Сейчас нет финального решения мастера.','death-outcome-not-pending');
          var isHero=!!entry.uid;if(isHero&&['creature-spared','creature-death'].indexOf(outcome)>=0||!isHero&&['death','instant-death','injury-unconscious'].indexOf(outcome)>=0)throw roomError('Этот исход не подходит выбранному участнику.','death-outcome-invalid');
          var stamp=now(),survives=outcome==='injury-unconscious'||outcome==='creature-spared',injuryResult=null;
          zeroHp.state=survives?'stabilized':'dead';zeroHp.pending=false;zeroHp.gmOutcome=outcome;zeroHp.unconsciousHours=outcome==='injury-unconscious'?rollDie(8):0;zeroHp.unconscious=outcome==='injury-unconscious';zeroHp.updatedAt=stamp;entry.zeroHp=zeroHp;if(!survives){entry.skipRounds=true;entry.deadRoundOverride=false;entry.skipRoundsUpdatedAt=stamp;entry.skipRoundsUpdatedBy=user.uid;}
          if(outcome==='injury-unconscious'){
            var rawInjury=details.injury&&typeof details.injury==='object'?details.injury:{},memberCharacter=entry.uid&&room.members&&room.members[entry.uid]&&room.members[entry.uid].character||{},injuries=(Array.isArray(entry.injuries)?entry.injuries:Array.isArray(memberCharacter.injuries)?memberCharacter.injuries:[]).slice(0,4);
            if(injuries.length>=4)throw roomError('У героя уже четыре тяжёлые травмы.','injury-limit');
            injuryResult={id:String(rawInjury.id||('fate-injury-'+stamp)).slice(0,120),key:String(rawInjury.key||'').slice(0,60),roll:Math.max(1,Math.min(20,Math.floor(Number(rawInjury.roll)||rollDie(20)))),icon:String(rawInjury.icon||'✦').slice(0,8),iconPath:/^images\/vtt-injuries\/[a-z0-9-]+\.png$/.test(String(rawInjury.iconPath||''))?String(rawInjury.iconPath):'',name:String(rawInjury.name||'Тяжёлая травма').slice(0,80),severity:String(rawInjury.severity||'Тяжёлая').slice(0,40),effect:String(rawInjury.effect||'Последствие определяет мастер.').slice(0,240),treatment:String(rawInjury.treatment||'Способ лечения определяет ГМ.').slice(0,240),penaltyPercent:Math.max(0,Math.min(30,Math.floor(Number(rawInjury.penaltyPercent)||10))),createdAt:stamp,source:'fate-decision'};
            injuries.push(injuryResult);entry.injuries=injuries;
            var baseHpMax=Math.max(1,Number(entry.baseHpMax||memberCharacter.baseHpMax||entry.hpMax||memberCharacter.hpMax)||1);entry.baseHpMax=baseHpMax;entry.hpMax=Math.max(1,Math.floor(baseHpMax*(100-injuryPenaltyPercent(injuries))/100));
          }
          order[index]=entry;
          var label=outcome==='injury-unconscious'?'Тяжёлая травма. Герой остаётся без сознания на '+zeroHp.unconsciousHours+' ч.':outcome==='instant-death'?'Истинная смерть: нить души оборвана, воскрешение невозможно.':outcome==='death'?'Душа покидает тело и возвращается в родной мир.':outcome==='creature-death'?'Существо погибло.':'Существо сражено, но остаётся живо.';
          var updates={'combat/order':order,'combat/updatedAt':stamp,combatEvent:{id:'death-outcome-'+stamp+'-'+participantKey,kind:survives?(outcome==='creature-spared'?'combat-defeated':'combat-stabilized'):'combat-death',name:entry.name||(isHero?'Герой':'Существо'),portrait:entry.portrait||'',targetKey:entry.key||'',text:label,coin:survives?'life':'death',outcome:survives?'success':'failure',deathState:zeroHp.state,fateOutcome:outcome,entityKind:isHero?'hero':'creature',trueDeath:outcome==='instant-death',injury:injuryResult,unconscious:outcome==='injury-unconscious',unconsciousHours:zeroHp.unconsciousHours,ts:stamp,revealAt:stamp+1450},updatedAt:stamp};
          function writeCreature(path){updates[path+'/zeroHp']=zeroHp;if(injuryResult){updates[path+'/injuries']=entry.injuries;updates[path+'/hpMax']=entry.hpMax;updates[path+'/baseHpMax']=entry.baseHpMax;}}
          if(entry.tokenId){(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,tokenIndex){if(token&&String(token.id)===String(entry.tokenId))writeCreature('scene/tokens/'+tokenIndex);});Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,tokenIndex){if(token&&String(token.id)===String(entry.tokenId))writeCreature('zones/'+zoneId+'/tokens/'+tokenIndex);});});}
          if(entry.uid&&room.members&&room.members[entry.uid]){updates['members/'+entry.uid+'/character/deathSaves']=zeroHp;if(injuryResult){updates['members/'+entry.uid+'/character/injuries']=entry.injuries;updates['members/'+entry.uid+'/character/hpMax']=entry.hpMax;updates['members/'+entry.uid+'/character/baseHpMax']=entry.baseHpMax;}updates['members/'+entry.uid+'/character/revision']=firebase.increment(1);updates['members/'+entry.uid+'/character/updatedAt']=stamp;updates['members/'+entry.uid+'/character/updatedBy']=user.uid;updates['members/'+entry.uid+'/character/source']='gm-death-outcome';}
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-participant-missing','death-outcome-invalid','death-outcome-not-pending','injury-limit'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    gmSetCombatOverride: function (participantKey, patch) {
      participantKey=String(participantKey||'').slice(0,160);patch=patch&&typeof patch==='object'?patch:{};
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Временные боевые правки доступны только мастеру.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[],index=order.findIndex(function(entry){return entry&&entry.key===participantKey;});
          if(index<0)throw roomError('Участник боя не найден.','combat-participant-missing');
          var entry=Object.assign({},order[index]),current=entry.gmCombatOverride&&typeof entry.gmCombatOverride==='object'?entry.gmCombatOverride:{},next={
            weaponDisabled:patch.weaponDisabled==null?!!current.weaponDisabled:!!patch.weaponDisabled,
            attackMod:Math.max(-20,Math.min(20,Math.floor(patch.attackMod==null?Number(current.attackMod)||0:Number(patch.attackMod)||0))),
            damageMod:Math.max(-20,Math.min(20,Math.floor(patch.damageMod==null?Number(current.damageMod)||0:Number(patch.damageMod)||0))),
            acMod:Math.max(-20,Math.min(20,Math.floor(patch.acMod==null?Number(current.acMod)||0:Number(patch.acMod)||0))),
            speedMod:Math.max(-30,Math.min(30,Math.floor(patch.speedMod==null?Number(current.speedMod)||0:Number(patch.speedMod)||0))),
            note:String(patch.note==null?current.note||'':patch.note).trim().slice(0,180),updatedAt:now(),updatedBy:user.uid
          };
          if(patch.clear===true)next={};entry.gmCombatOverride=next;order[index]=entry;
          return firebase.update(roomRef(session.code),{'combat/order':order,'combat/updatedAt':now(),updatedAt:now()}).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-participant-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    useCombatAction: function (actionType, participantKey, actionDetails) {
      actionType = String(actionType || '').toLowerCase();
      participantKey = String(participantKey || '').slice(0, 160);
      actionDetails=actionDetails&&typeof actionDetails==='object'?actionDetails:{};
      if (['long','short','reaction','free'].indexOf(actionType) < 0) return Promise.reject(roomError('Неизвестный тип действия.', 'combat-action-invalid'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var combat = room.combat, order = combat && Array.isArray(combat.order) ? combat.order.slice() : [];
          if (!combat || !combat.active || !order.length) throw roomError('Сейчас нет активного боя.', 'combat-missing');
          var turnIndex = Math.max(0, Math.min(order.length - 1, Number(combat.turnIndex) || 0));
          var index = -1;
          if (session.role === 'master') {
            index = participantKey ? order.findIndex(function (entry) { return entry && entry.key === participantKey; }) : turnIndex;
          } else {
            index = participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey&&combatEntryControlledByUid(entry,user.uid);}):order.findIndex(function (entry) { return entry && entry.uid === user.uid; });
          }
          if (index < 0) throw roomError('Участник боя не найден.', 'combat-participant-missing');
          if ((actionType === 'long' || actionType === 'short') && index !== turnIndex) throw roomError('Длинное и короткое действие доступны только в свой ход.', 'combat-not-turn');
          var entry = combatEntryWithRoomStatuses(room, Object.assign({}, order[index]));
          var economy = Object.assign({ long:1, short:1, reaction:1 }, entry.economy || {});
          var restrictions = combatRestrictions(entry);
          if (actionType !== 'free' && restrictions.blocked[actionType]) throw roomError(restrictions.reasons[0] || 'Текущее состояние запрещает это действие.', 'combat-status-blocked');
          if (actionType !== 'free' && Number(economy[actionType] || 0) < 1) throw roomError('Это действие уже израсходовано.', 'combat-action-spent');
          if (actionType !== 'free') economy[actionType] = Math.max(0, Number(economy[actionType] || 0) - 1);
          if (restrictions.slowed && actionType === 'long') economy.short = 0;
          if (restrictions.slowed && actionType === 'short') economy.long = 0;
          entry.economy = economy;
          order[index] = entry;
          var labels = { long:'длинное действие', short:'короткое действие', reaction:'реакцию', free:'свободное действие' },detailLabel=String(actionDetails.label||'').trim().slice(0,100),detailText=String(actionDetails.text||'').trim().slice(0,220),targetName=String(actionDetails.targetName||'').trim().slice(0,100);
          var stamp = now(),eventId='combat-action-'+stamp+'-'+Math.random();
          return firebase.update(roomRef(session.code), {
            'combat/order':order, 'combat/updatedAt':stamp,
            combatEvent:{ id:eventId, kind:'combat-action', name:entry.name || 'Участник', portrait:entry.portrait || '', text:'Использует '+labels[actionType]+(detailLabel?': '+detailLabel:'')+(targetName?' → '+targetName:'')+(detailText?' · '+detailText:'')+'.', actionType:actionType, actionDetails:{label:detailLabel,text:detailText,targetName:targetName,targetKey:String(actionDetails.targetKey||'').slice(0,160)}, ts:stamp },
            updatedAt:stamp
          }).then(function () { return refreshRoom(session.code).then(function () { return api.getSnapshot(); }); });
        });
      }).catch(function (error) {
        if (error && ['room-required','room-not-found','combat-missing','combat-participant-missing','combat-not-turn','combat-action-spent','combat-action-invalid','combat-status-blocked'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmAddInventoryItem: function (memberUid, item) {
      memberUid = String(memberUid || '').slice(0, 128);
      var stamp = now();
      var operationId = 'gm-inventory-add-' + stamp + '-' + Math.random().toString(36).slice(2, 9);
      var normalizedItem = normalizeInventoryOperationItem(item, 'zg-item-' + operationId);
      if (!memberUid) return Promise.reject(roomError('Герой для предмета не выбран.', 'member-required'));
      if (!normalizedItem.name) return Promise.reject(roomError('Укажите название предмета.', 'inventory-item-invalid'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Добавлять предметы может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var member = room.members && room.members[memberUid];
          if (!member || member.role !== 'player' || !member.character) throw roomError('Лист игрока пока недоступен.', 'character-missing');
          var store = syncOutbox();
          if (!store || !store.applyInventoryOperations) throw roomError('Обработчик инвентаря недоступен. Обновите страницу.', 'inventory-operation-unavailable');
          var abortCode = '';
          var characterRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + memberUid + '/character');
          return firebase.runTransaction(characterRef, function (current) {
            var applied = store.applyInventoryOperations(current, [{type:'add',field:'inventoryItems',itemId:normalizedItem.itemId,item:normalizedItem}], {
              updatedAt:stamp,
              updatedBy:user.uid,
              source:'gm-inventory-add',
              operationId:operationId
            });
            if (!applied.ok) {
              abortCode = applied.error;
              return;
            }
            return applied.character;
          }).then(function (result) {
            if (!result || !result.committed) {
              if (abortCode === 'inventory-full') throw roomError('В инвентаре уже 80 предметов.', 'inventory-full');
              throw roomError('Лист игрока изменился или недоступен. Повторите попытку.', 'character-missing');
            }
            var appliedCharacter = result.snapshot && result.snapshot.val ? result.snapshot.val() : null;
            appendSyncEvent(appliedCharacter || member.character, 'local→room', 'gm-inventory-add', 'ack');
            return refreshRoom(session.code).catch(function () { return currentRoom; }).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['member-required','master-only','room-not-found','character-missing','inventory-item-invalid','inventory-full','inventory-operation-unavailable'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    // GM edits from the live bag are deliberately section-scoped. Never copy
    // the whole character here: HP, statuses, combat resources and a player's
    // newer local sheet must remain untouched.
    gmUpdateCharacterSections: function (memberUid, changes) {
      memberUid = String(memberUid || '').slice(0, 128);
      changes = changes && typeof changes === 'object' ? changes : {};
      var stamp = now();
      var operationId = 'gm-character-section-' + stamp + '-' + Math.random().toString(36).slice(2, 9);
      if (!memberUid) return Promise.reject(roomError('Герой не выбран.', 'member-required'));
      var hasInventory = Array.isArray(changes.inventoryItems) || Array.isArray(changes.equipItems);
      var rawMagicOperation = changes.magicOperation && typeof changes.magicOperation === 'object' ? changes.magicOperation : null;
      var magicOperation = rawMagicOperation ? {
        type:boundedText(rawMagicOperation.type, 24),
        spellId:boundedText(rawMagicOperation.spellId, 160),
        spellType:boundedText(rawMagicOperation.spellType, 16),
        learned:rawMagicOperation.learned === true,
        prepared:rawMagicOperation.prepared === true
      } : null;
      var hasMagicOperation = !!(magicOperation && ['add','remove','learn','prepare'].indexOf(magicOperation.type) >= 0 && magicOperation.spellId);
      var hasMagic = hasMagicOperation || changes.preparedSpells && typeof changes.preparedSpells === 'object' || Array.isArray(changes.spellRefs) || changes.spellsLearned && typeof changes.spellsLearned === 'object';
      if (!hasInventory && !hasMagic) return Promise.reject(roomError('Нет изменений для сохранения.', 'character-section-empty'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Редактировать чужой лист может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var member = room.members && room.members[memberUid];
          if (!member || member.role !== 'player' || !member.character) throw roomError('Лист игрока пока недоступен.', 'character-missing');
          var expectedRevision = Number(changes.expectedRevision);
          var abortCode = '';
          var characterRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + memberUid + '/character');
          return firebase.runTransaction(characterRef, function (current) {
            if (!current || typeof current !== 'object') { abortCode = 'character-missing'; return; }
            var revision = Math.max(0, Number(current.revision) || 0);
            if (!hasMagicOperation && Number.isFinite(expectedRevision) && revision !== expectedRevision) { abortCode = 'character-revision-conflict'; return; }
            var next = Object.assign({}, current);
            if (hasInventory) {
              next.inventoryItems = sessionItems(Array.isArray(changes.inventoryItems) ? changes.inventoryItems : current.inventoryItems, 80);
              next.equipItems = sessionItems(Array.isArray(changes.equipItems) ? changes.equipItems : current.equipItems, 40);
            }
            if (hasMagic) {
              var refs = hasMagicOperation ? current.spellRefs : (Array.isArray(changes.spellRefs) ? changes.spellRefs : current.spellRefs);
              refs = (Array.isArray(refs) ? refs : []).map(function (id) { return boundedText(id, 160); }).filter(Boolean).filter(function (id, index, list) { return list.indexOf(id) === index; }).slice(0, 120);
              var learnedSource = hasMagicOperation ? current.spellsLearned : (changes.spellsLearned && typeof changes.spellsLearned === 'object' ? changes.spellsLearned : current.spellsLearned);
              var learned = {};
              refs.forEach(function (id) { if (learnedSource && learnedSource[id] === true) learned[id] = true; else if (learnedSource && learnedSource[id] === false) learned[id] = false; });
              var preparedSource = hasMagicOperation ? current.preparedSpells : (changes.preparedSpells && typeof changes.preparedSpells === 'object' ? changes.preparedSpells : current.preparedSpells);
              var prepared = { kodex:[], folio:[], obrad:[] };
              Object.keys(prepared).forEach(function (type) {
                prepared[type] = (Array.isArray(preparedSource && preparedSource[type]) ? preparedSource[type] : []).map(function (id) { return boundedText(id, 160); }).filter(function (id, index, list) { return refs.indexOf(id) >= 0 && learned[id] === true && list.indexOf(id) === index; }).slice(0, 24);
              });
              if (hasMagicOperation) {
                var spellId = magicOperation.spellId;
                if (magicOperation.type === 'add') {
                  if (refs.indexOf(spellId) < 0 && refs.length < 120) refs.push(spellId);
                  if (!Object.prototype.hasOwnProperty.call(learned, spellId)) learned[spellId] = false;
                } else if (magicOperation.type === 'remove') {
                  refs = refs.filter(function (id) { return id !== spellId; });
                  delete learned[spellId];
                  Object.keys(prepared).forEach(function (type) { prepared[type] = prepared[type].filter(function (id) { return id !== spellId; }); });
                } else if (magicOperation.type === 'learn') {
                  if (refs.indexOf(spellId) < 0 && refs.length < 120) refs.push(spellId);
                  learned[spellId] = magicOperation.learned;
                  if (!magicOperation.learned) Object.keys(prepared).forEach(function (type) { prepared[type] = prepared[type].filter(function (id) { return id !== spellId; }); });
                } else if (magicOperation.type === 'prepare') {
                  var spellType = ['kodex','folio','obrad'].indexOf(magicOperation.spellType) >= 0 ? magicOperation.spellType : 'kodex';
                  Object.keys(prepared).forEach(function (type) { prepared[type] = prepared[type].filter(function (id) { return id !== spellId; }); });
                  if (magicOperation.prepared && refs.indexOf(spellId) >= 0 && learned[spellId] === true && prepared[spellType].length < 24) prepared[spellType].push(spellId);
                }
              }
              next.spellRefs = refs;
              next.spellsLearned = learned;
              next.preparedSpells = prepared;
            }
            next.revision = revision + 1;
            next.updatedAt = stamp;
            next.updatedBy = user.uid;
            next.source = hasInventory && hasMagic ? 'gm-character-sections' : hasInventory ? 'gm-inventory-edit' : 'gm-magic-edit';
            next.lastOperationId = operationId;
            return next;
          }).then(function (result) {
            if (!result || !result.committed) {
              if (abortCode === 'character-revision-conflict') throw roomError('Игрок изменил лист одновременно. Обновите сумку и повторите действие.', 'character-revision-conflict');
              throw roomError('Лист игрока изменился или недоступен.', 'character-missing');
            }
            return refreshRoom(session.code).catch(function () { return currentRoom; }).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['member-required','master-only','room-not-found','character-missing','character-revision-conflict','character-section-empty'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmAddJournalEntry: function (memberUid, entry) {
      memberUid = String(memberUid || '').slice(0, 128);
      var stamp = now();
      var operationId = 'gm-journal-add-' + stamp + '-' + Math.random().toString(36).slice(2, 9);
      var normalizedEntry = normalizeJournalOperationEntry(entry, operationId, { updatedAt:stamp });
      if (!memberUid) return Promise.reject(roomError('Герой для записи не выбран.', 'member-required'));
      if (!normalizedEntry.title && !normalizedEntry.text.trim()) return Promise.reject(roomError('Заполните заголовок или текст записи.', 'journal-entry-invalid'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Добавлять записи может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var member = room.members && room.members[memberUid];
          if (!member || member.role !== 'player' || !member.character) throw roomError('Лист игрока пока недоступен.', 'character-missing');
          normalizedEntry.updatedBy = user.uid;
          var abortCode = '';
          var characterRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + memberUid + '/character');
          return firebase.runTransaction(characterRef, function (current) {
            var applied = applyJournalDomainOperation(current, {type:'add',entry:normalizedEntry}, {
              updatedAt:stamp,
              updatedBy:user.uid,
              source:'gm-journal-add',
              operationId:operationId
            });
            if (!applied.ok) {
              abortCode = applied.error;
              return;
            }
            return applied.character;
          }).then(function (result) {
            if (!result || !result.committed) {
              if (abortCode === 'journal-full') throw roomError('В журнале комнаты уже 80 записей.', 'journal-full');
              throw roomError('Лист игрока изменился или недоступен. Повторите попытку.', 'character-missing');
            }
            var appliedCharacter = result.snapshot && result.snapshot.val ? result.snapshot.val() : null;
            appendSyncEvent(appliedCharacter || member.character, 'master→room', 'gm-journal-add', 'ack');
            return refreshRoom(session.code).catch(function () { return currentRoom; }).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['member-required','master-only','room-not-found','character-missing','journal-entry-invalid','journal-full'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmUpdateJournalEntry: function (memberUid, journalId, patch) {
      memberUid=String(memberUid||'').slice(0,128);journalId=String(journalId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,120);patch=patch&&typeof patch==='object'?patch:{};
      if(!memberUid||!journalId)return Promise.reject(roomError('Запись журнала не выбрана.','journal-entry-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Редактировать записи может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[memberUid];
          if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока пока недоступен.','character-missing');
          var stamp=now(),abortCode='',operationId='gm-journal-update-'+journalId+'-'+stamp,characterRef=firebase.ref(db,'rooms/'+session.code+'/members/'+memberUid+'/character');
          return firebase.runTransaction(characterRef,function(current){
            if(!current||!Array.isArray(current.journalEntries)){abortCode='character-missing';return;}
            var index=current.journalEntries.findIndex(function(entry){return entry&&String(entry.journalId||'')===journalId&&!Number(entry.deletedAt||0);});if(index<0){abortCode='request-missing';return;}
            var entries=current.journalEntries.slice(),existing=entries[index];
            entries[index]=normalizeJournalOperationEntry(Object.assign({},existing,{title:String(patch.title==null?existing.title:patch.title),text:String(patch.text==null?existing.text:patch.text),playerCanDelete:patch.playerCanDelete===true}),journalId,{updatedAt:stamp,updatedBy:user.uid});
            var applied=applyJournalDomainOperation(current,{type:'replace',entries:entries},{updatedAt:stamp,updatedBy:user.uid,source:'gm-journal-update',operationId:operationId});
            if(!applied.ok){abortCode=applied.error;return;}return applied.character;
          }).then(function(result){
            if(!result||!result.committed)throw roomError(abortCode==='request-missing'?'Запись больше не найдена.':'Лист игрока недоступен. Повторите попытку.',abortCode||'character-missing');
            var appliedCharacter=result.snapshot&&result.snapshot.val?result.snapshot.val():null;
            appendSyncEvent(appliedCharacter||member.character,'master→room','gm-journal-update','ack');
            return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','character-missing','request-missing','journal-entry-invalid'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    gmDeleteJournalEntry: function (memberUid, journalId) {
      memberUid=String(memberUid||'').slice(0,128);journalId=String(journalId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,120);
      if(!memberUid||!journalId)return Promise.reject(roomError('Запись журнала не выбрана.','journal-entry-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Удалять записи может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[memberUid];
          if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока пока недоступен.','character-missing');
          var stamp=now(),abortCode='',operationId='gm-journal-delete-'+journalId+'-'+stamp,characterRef=firebase.ref(db,'rooms/'+session.code+'/members/'+memberUid+'/character');
          return firebase.runTransaction(characterRef,function(current){
            if(!current||!Array.isArray(current.journalEntries)){abortCode='character-missing';return;}
            var index=current.journalEntries.findIndex(function(entry){return entry&&String(entry.journalId||'')===journalId&&!Number(entry.deletedAt||0);});if(index<0){abortCode='request-missing';return;}
            var entries=current.journalEntries.slice(),existing=entries[index];
            entries[index]=normalizeJournalOperationEntry(Object.assign({},existing,{deletedAt:stamp}),journalId,{updatedAt:stamp,updatedBy:user.uid});
            var applied=applyJournalDomainOperation(current,{type:'replace',entries:entries},{updatedAt:stamp,updatedBy:user.uid,source:'gm-journal-delete',operationId:operationId});
            if(!applied.ok){abortCode=applied.error;return;}return applied.character;
          }).then(function(result){
            if(!result||!result.committed)throw roomError(abortCode==='request-missing'?'Запись больше не найдена.':'Лист игрока недоступен. Повторите попытку.',abortCode||'character-missing');
            var appliedCharacter=result.snapshot&&result.snapshot.val?result.snapshot.val():null;
            appendSyncEvent(appliedCharacter||member.character,'master→room','gm-journal-delete','ack');
            return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','character-missing','request-missing','journal-entry-invalid'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    gmSendDelivery: function (memberUid, value) {
      return api.gmSendDeliveries([memberUid],value);
    },

    gmSendDeliveries: function (memberUids, value) {
      memberUids=(Array.isArray(memberUids)?memberUids:[memberUids]).map(function(uid){return String(uid||'').slice(0,160);}).filter(Boolean).filter(function(uid,index,list){return list.indexOf(uid)===index;}).slice(0,40);
      value=value&&typeof value==='object'?value:{};
      var deliveryFromOutbox=!!value.fromOutbox;
      var suppliedDeliveryOperationId=String(value.operationId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,150);
      var deliveryOperationId=suppliedDeliveryOperationId||'gm-delivery-op-'+now()+'-'+Math.random().toString(36).slice(2,8);
      var queuedDeliveryValue;
      try{queuedDeliveryValue=JSON.parse(JSON.stringify(value));}catch(queueCloneError){queuedDeliveryValue={};}
      delete queuedDeliveryValue.operationId;
      delete queuedDeliveryValue.fromOutbox;
      var kind=['item','quest','text','image'].indexOf(value.kind)>=0?value.kind:'text';
      var mood=['calm','solemn','ominous'].indexOf(value.mood)>=0?value.mood:'calm';
      var deliverySoundIds=['auto','none','paper','seal','reward','mystic'];
      var soundId=deliverySoundIds.indexOf(String(value.soundId||'auto').toLowerCase())>=0?String(value.soundId||'auto').toLowerCase():'auto';
      var presentation=kind==='image'&&value.presentation==='cinematic'?'cinematic':'card';
      var privateDelivery=kind==='text'&&value.privateDelivery===true;
      var title=String(value.title||'').trim().slice(0,180);
      var body=String(value.text||'').trim().slice(0,6000);
      var image=String(value.image||'').trim();
      var deliveryDiagnosticBatchId=deliveryOperationId;
      var deliveryDiagnostics=[];
      var deliveryWriteCommitted=false;
      var deliveryQueueResult={ok:false,skipped:true};
      if(!tabCanWrite())return Promise.reject(roomError('Эта вкладка работает только для просмотра. Передайте управление ей перед выдачей.','tab-read-only'));
      if(image.length>350000)return Promise.reject(roomError('Изображение слишком большое для игровой комнаты.','delivery-image-large'));
      if(image&&!/^(?:https?:|data:image\/|images\/|\.?\.?\/)/i.test(image))image='';
      if(!memberUids.length)return Promise.reject(roomError('Выберите хотя бы одного игрока.','member-required'));
      if(!title)return Promise.reject(roomError('Укажите название выдачи.','delivery-title-required'));
      if(value.privateDelivery===true&&!privateDelivery)return Promise.reject(roomError('Скрытый канал доступен только для текста.','delivery-private-kind'));
      if(privateDelivery&&memberUids.length!==1)return Promise.reject(roomError('Скрытый текст можно отправить только одному игроку.','delivery-private-target'));
      var rawPayload=value.payload&&typeof value.payload==='object'?value.payload:{},payload={};
      if(kind==='item'){
        var bundleImageSize=image.length;
        var normalizeDeliveryItem=function(source,fallbackTitle,fallbackBody,fallbackImage){
          source=source&&typeof source==='object'?source:{};
          var itemImage=String(source.imageThumb||source.image||fallbackImage||'').trim();
          if(itemImage&&!/^(?:https?:|data:image\/|images\/|\.?\.?\/)/i.test(itemImage))itemImage='';
          bundleImageSize+=itemImage===image?0:itemImage.length;
          return{
            name:String(source.name||source.title||fallbackTitle||'Предмет').trim().slice(0,200),
            icon:String(source.icon||'📦').slice(0,20),
            image:itemImage,
            category:String(source.category||source.cat||'other').trim().slice(0,80),
            description:String(source.description||source.desc||source.text||fallbackBody||'').trim().slice(0,4000),
            effects:String(source.effects||source.effect||'').trim().slice(0,2000),
            damageFormula:String(source.damageFormula||source.damage||'').trim().slice(0,40),
            damageType:String(source.damageType||'').trim().slice(0,80),
            acBonus:Math.max(-99,Math.min(99,Number(source.acBonus!=null?source.acBonus:source.defense)||0)),
            attackStat:['str','dex','int','cha','per','con'].indexOf(source.attackStat)>=0?source.attackStat:'',
            range:String(source.range||'').trim().slice(0,80),
            weight:Math.max(0,Math.min(9999,Number(source.weight)||0)),
            slot:['','weapon','head','armor','cloak','hands','legs','accessory1','accessory2','talisman','belt'].indexOf(source.slot)>=0?source.slot:'',
            rarity:['common','uncommon','rare','epic','legendary'].indexOf(String(source.rarity||''))>=0?String(source.rarity):'common',
            presentationFx:['none','dust','embers','arcane'].indexOf(String(source.presentationFx||''))>=0?String(source.presentationFx):'none',
            qty:Math.max(1,Math.min(999,Math.floor(Number(source.qty)||1))),
            equipped:false
          };
        };
        var rawItems=Array.isArray(rawPayload.items)?rawPayload.items.slice(0,20):[];
        if(rawItems.some(function(source){return String(source&&source.image||'').length>350000;}))return Promise.reject(roomError('Изображение предмета слишком большое для игровой комнаты.','delivery-image-large'));
        if(rawItems.length)payload.items=rawItems.map(function(source){return normalizeDeliveryItem(source,title,body,'');});
        else payload.item=normalizeDeliveryItem(rawPayload,title,body,image);
        if(bundleImageSize>350000)return Promise.reject(roomError('Суммарный размер изображений набора слишком большой.','delivery-image-large'));
      }else if(kind==='quest'){
        var rawQuest=rawPayload.quest&&typeof rawPayload.quest==='object'?rawPayload.quest:rawPayload;
        var questId=String(rawQuest.questId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
        if(!questId)questId=('quest-'+deliveryOperationId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
        var questStatus=['new','active','completed','failed'].indexOf(String(rawQuest.status||''))>=0?String(rawQuest.status):'new';
        var questImportance=String(rawQuest.importance||'')==='secondary'?'secondary':'main';
        payload.quest={
          questId:questId,
          title:title,
          text:body,
          icon:String(rawQuest.icon||'✦').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,12),
          image:image,
          imageFit:String(rawQuest.imageFit||'')==='cover'?'cover':'contain',
          status:questStatus,
          importance:questImportance
        };
        payload.playerCanDelete=rawPayload.playerCanDelete!==false;
      }else if(kind==='image'){
        payload.saveToJournal=rawPayload.saveToJournal===true;
        payload.playerCanDelete=rawPayload.playerCanDelete!==false;
        payload.compression=['compact','balanced','quality'].indexOf(String(rawPayload.compression||''))>=0
          ? String(rawPayload.compression)
          : 'balanced';
      }else if(kind==='text'){
        var journalMode=['message','letter','place'].indexOf(String(rawPayload.journalMode||''))>=0
          ? String(rawPayload.journalMode)
          : rawPayload.saveToJournal===false?'message':'letter';
        payload.journalMode=journalMode;
        payload.saveToJournal=journalMode!=='message';
        payload.playerCanDelete=rawPayload.playerCanDelete!==false;
      }
      if(!deliveryFromOutbox){
        deliveryQueueResult=queueGameplayOperation('gm-delivery',deliveryOperationId,{
          memberUids:memberUids.slice(),
          value:queuedDeliveryValue
        });
        if(!deliveryQueueResult.ok&&!connected){
          return Promise.reject(roomError('Нет связи, а локальная очередь выдачи недоступна.',deliveryQueueResult.error||'operation-queue-unavailable'));
        }
      }
      if(!connected){
        appendOperationEvent('gm-delivery',deliveryOperationId,'queued-offline',{kind:kind,name:title,targetCount:memberUids.length});
        return Promise.resolve(gameplayOperationSnapshot('gm-delivery',deliveryOperationId));
      }
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session||session.role!=='master')throw roomError('Выдавать награды может только мастер.','master-only');
        var privateExistingPromise=privateDelivery
          ? firebase.get(firebase.ref(db,'privateDeliveries/'+session.code+'/'+memberUids[0])).then(function(snapshot){return snapshot.exists()&&snapshot.val()||{};})
          : Promise.resolve({});
        return Promise.all([readRoom(session.code),privateExistingPromise]).then(function(results){
          var room=results[0],privateExisting=results[1]||{};
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var members=memberUids.map(function(memberUid){var member=room.members&&room.members[memberUid];if(!member||member.role!=='player'||!member.characterId||!member.character)throw roomError('Лист одного из выбранных игроков недоступен.','character-missing');return{uid:memberUid,member:member};});
          var stamp=now(),updates={},privateUpdates={},newDeliveryCount=0;
          members.forEach(function(target,index){
            var deliveryId='gm-delivery-'+deliveryOperationId+'-'+index;
            var diagnostic={id:deliveryId,kind:kind,name:title,targetUid:target.uid,targetCount:1,targetKeys:[]};
            deliveryDiagnostics.push(diagnostic);
            var appliedDeliveryIds=target.member.character&&Array.isArray(target.member.character.appliedDeliveryIds)?target.member.character.appliedDeliveryIds:[];
            var targetDeliveries=privateDelivery?privateExisting:target.member.gmDeliveries||{};
            if(targetDeliveries&&targetDeliveries[deliveryId]||appliedDeliveryIds.indexOf(deliveryId)>=0){
              appendOperationEvent('gm-delivery',deliveryId,'already-pending',diagnostic);
              return;
            }
            newDeliveryCount++;
            appendOperationEvent('gm-delivery',deliveryId,'sending',diagnostic);
            var deliveryRecord={
              id:deliveryId,
              batchId:members.length>1?deliveryOperationId:'',
              kind:kind,
              mood:mood,
              soundId:soundId,
              presentation:presentation,
              privateDelivery:privateDelivery,
              showPopup:value.showPopup!==false,
              title:title,
              text:body,
              image:image,
              payload:payload,
              status:'pending',
              createdAt:stamp,
              createdBy:user.uid
            };
            if(privateDelivery)privateUpdates[deliveryId]=deliveryRecord;
            else updates['members/'+target.uid+'/gmDeliveries/'+deliveryId]=deliveryRecord;
            var deliveries=targetDeliveries,resolved=Object.keys(deliveries).filter(function(key){
              return deliveries[key]&&deliveries[key].status&&deliveries[key].status!=='pending';
            }).sort(function(a,b){return Number(deliveries[b].resolvedAt||deliveries[b].createdAt||0)-Number(deliveries[a].resolvedAt||deliveries[a].createdAt||0);});
            resolved.slice(30).forEach(function(key){
              if(privateDelivery)privateUpdates[key]=null;
              else updates['members/'+target.uid+'/gmDeliveries/'+key]=null;
            });
          });
          if(!newDeliveryCount){
            removeGameplayOperation(deliveryOperationId);
            return refreshRoom(session.code).then(function(){return api.getSnapshot();});
          }
          var deliveryWrite;
          if(privateDelivery){
            deliveryWrite=firebase.update(firebase.ref(db,'privateDeliveries/'+session.code+'/'+members[0].uid),privateUpdates);
          }else{
            updates.updatedAt=stamp;
            deliveryWrite=firebase.update(roomRef(session.code),updates);
          }
          return deliveryWrite.then(function(){
            deliveryWriteCommitted=true;
            if(!removeGameplayOperation(deliveryOperationId))appendOperationEvent('gm-delivery',deliveryOperationId,'queue-remove-failed',{kind:kind,name:title,targetCount:memberUids.length});
            deliveryDiagnostics.forEach(function(diagnostic){
              appendOperationEvent('gm-delivery',diagnostic.id,'pending-player',diagnostic);
            });
            return refreshRoom(session.code).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(deliveryDiagnostics.length){
          deliveryDiagnostics.forEach(function(diagnostic){
            appendOperationEvent('gm-delivery',diagnostic.id,deliveryWriteCommitted?'send-refresh-failed':'send-failed',diagnostic,error);
          });
        }else{
          appendOperationEvent('gm-delivery',deliveryDiagnosticBatchId,'send-failed',{kind:kind,name:title,targetCount:memberUids.length},error);
        }
        markGameplayOperationError(deliveryOperationId,error);
        if(terminalGameplayError(error))removeGameplayOperation(deliveryOperationId);
        if(deliveryWriteCommitted)return api.getSnapshot();
        if(!deliveryFromOutbox&&deliveryQueueResult.ok&&!terminalGameplayError(error)){
          return gameplayOperationSnapshot('gm-delivery',deliveryOperationId);
        }
        if(error&&['member-required','delivery-title-required','delivery-image-large','delivery-private-kind','delivery-private-target','master-only','room-not-found','character-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    sharePresentation: function (recipientUids, value) {
      recipientUids=(Array.isArray(recipientUids)?recipientUids:[recipientUids]).map(function(uid){return String(uid||'').slice(0,160);}).filter(Boolean).filter(function(uid,index,list){return list.indexOf(uid)===index;}).slice(0,12);
      value=value&&typeof value==='object'?value:{};
      if(!tabCanWrite())return Promise.reject(roomError('Эта вкладка работает только для просмотра. Передайте управление ей перед показом.','tab-read-only'));
      if(!recipientUids.length)return Promise.reject(roomError('Выберите, кому показать карточку.','member-required'));
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session||session.role!=='player')throw roomError('Показывать свои карточки участникам может подключённый игрок.','player-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var sender=room.members&&room.members[user.uid];
          if(!sender||sender.role!=='player')throw roomError('Игрок не найден в этой комнате.','player-missing');
          var allowed={};
          if(room.masterUid)allowed[String(room.masterUid)]=true;
          Object.keys(room.members||{}).forEach(function(uid){
            var member=room.members[uid];
            if(member&&member.role==='player'&&uid!==user.uid&&member.online!==false)allowed[String(uid)]=true;
          });
          var targets=recipientUids.filter(function(uid){return allowed[uid];});
          if(!targets.length)throw roomError('Выбранные участники сейчас недоступны.','member-required');
          var kind=['item','spell','ability','quest','text','image'].indexOf(String(value.kind||''))>=0?String(value.kind):'text';
          var title=String(value.title||'').trim().slice(0,200);
          var body=String(value.text||'').trim().slice(0,6000);
          var image=String(value.image||'').trim();
          if(!title)throw roomError('У карточки нет названия.','presentation-title-required');
          if(image.length>350000)throw roomError('Изображение слишком большое для игровой комнаты.','presentation-image-large');
          if(image&&!/^(?:https?:|data:image\/|images\/|assets\/|\.?\.?\/)/i.test(image))image='';
          var rawPayload={};
          try{rawPayload=JSON.parse(JSON.stringify(value.payload&&typeof value.payload==='object'?value.payload:{}));}catch(ignore){rawPayload={};}
          var stamp=now(),senderCharacter=sender.character||{};
          var record={
            id:'player-share-'+stamp+'-'+Math.random().toString(36).slice(2,9),
            previewOnly:true,
            kind:kind,
            mood:['calm','solemn','ominous'].indexOf(String(value.mood||''))>=0?String(value.mood):'solemn',
            presentation:kind==='image'&&value.presentation==='cinematic'?'cinematic':'card',
            showPopup:true,
            title:title,
            text:body,
            image:image,
            payload:rawPayload,
            senderUid:user.uid,
            senderName:String(senderCharacter.name||sender.name||'Игрок').slice(0,160),
            senderPortrait:String(senderCharacter.portrait||senderCharacter.image||senderCharacter.avatar||'').slice(0,350000),
            recipientUids:targets,
            createdAt:stamp,
            expiresAt:stamp+120000
          };
          return firebase.set(firebase.ref(db,'rooms/'+session.code+'/members/'+user.uid+'/sharedPresentation'),record).then(function(){
            return refreshRoom(session.code).catch(function(){return room;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&['tab-read-only','player-only','player-missing','room-not-found','member-required','presentation-title-required','presentation-image-large'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    acknowledgeGmDelivery: function (deliveryId, status) {
      deliveryId=String(deliveryId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
      status=['applied','failed'].indexOf(status)>=0?status:'applied';
      var deliveryDiagnostic=null;
      var deliveryAckWritten=false;
      if(!deliveryId)return Promise.resolve(api.getSnapshot());
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session||session.role!=='player')return api.getSnapshot();
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var member=room.members&&room.members[user.uid];
          var sharedDelivery=member&&member.gmDeliveries&&member.gmDeliveries[deliveryId];
          var privateDelivery=currentPrivateDeliveries&&currentPrivateDeliveries[deliveryId];
          var delivery=sharedDelivery||privateDelivery;
          if(!delivery||delivery.status!=='pending')return api.getSnapshot();
          deliveryDiagnostic={kind:delivery.kind||'',name:delivery.title||'',targetUid:user.uid,targetCount:1};
          appendOperationEvent('gm-delivery',deliveryId,'acknowledging',deliveryDiagnostic);
          var updates={};
          var targetRef;
          if(privateDelivery&&privateDelivery.privateDelivery===true){
            updates.status=status;
            updates.resolvedAt=now();
            targetRef=firebase.ref(db,'privateDeliveries/'+session.code+'/'+user.uid+'/'+deliveryId);
          }else{
            updates['gmDeliveries/'+deliveryId+'/status']=status;
            updates['gmDeliveries/'+deliveryId+'/resolvedAt']=now();
            targetRef=firebase.ref(db,'rooms/'+session.code+'/members/'+user.uid);
          }
          return firebase.update(targetRef,updates).then(function(){
            deliveryAckWritten=true;
            appendOperationEvent('gm-delivery',deliveryId,status==='applied'?'applied':'player-failed',deliveryDiagnostic);
            if(privateDelivery&&privateDelivery.privateDelivery===true)return api.getSnapshot();
            return refreshRoom(session.code).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(deliveryDiagnostic)appendOperationEvent('gm-delivery',deliveryId,deliveryAckWritten?'ack-refresh-failed':'ack-failed',deliveryDiagnostic,error);
        if(error&&error.code==='room-not-found')throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmProposeCharacterPatch: function (memberUid, operation) {
      memberUid=String(memberUid||'').slice(0,128);operation=operation||{};
      var field=String(operation.field||''),patch=normalizeCharacterFieldPatch(field,operation.value);
      var reason=String(operation.reason||'').trim().slice(0,1000);
      if(!memberUid)return Promise.reject(roomError('Сначала выберите героя.','member-required'));
      if(patch===undefined)return Promise.reject(roomError('Это поле нельзя обновлять предложением.','character-patch-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Предлагать обновления может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[memberUid];
          if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока пока недоступен.','character-missing');
          var proposalId='field-update-'+now()+'-'+Math.random().toString(36).slice(2,8),abortCode='',stamp=now();
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+memberUid),function(current){
            var character=current&&current.character;
            if(!current||current.role!=='player'||!character){abortCode='character-missing';return;}
            var existing=current.characterUpdateProposal;
            if(existing&&['pending','approved'].indexOf(existing.status)>=0){abortCode='proposal-pending';return;}
            var baseValue=normalizeCharacterFieldPatch(field,character[field]);
            current.characterUpdateProposal={
              id:proposalId,
              kind:'field-patch',
              status:'pending',
              field:field,
              baseRevision:Math.max(0,Number(character.revision)||0),
              baseSignature:characterFieldPatchSignature(field,baseValue),
              baseValue:baseValue,
              patchValue:patch,
              reason:reason,
              createdAt:stamp,
              createdBy:user.uid
            };
            current.messages=Object.assign({},current.messages||{});
            current.messages[proposalId]={
              id:proposalId,uid:memberUid,kind:'character-update',name:'Мир Зарготы',
              portrait:'',text:'Мастер предлагает точечное обновление листа героя.',ts:stamp
            };
            return current;
          }).then(function(result){
            if(!result||!result.committed){
              if(abortCode==='proposal-pending')throw roomError('Предыдущее обновление ещё ждёт решения игрока.','proposal-pending');
              throw roomError('Лист игрока изменился или недоступен.','character-missing');
            }
            return firebase.update(roomRef(session.code),{updatedAt:stamp}).catch(function(){return null;}).then(function(){
              return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
            });
          });
        });
      }).catch(function(error){
        if(error&&['member-required','master-only','room-not-found','character-missing','proposal-pending','character-patch-invalid'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveCharacterPatchProposal: function (accepted) {
      accepted=accepted===true;
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='player')throw roomError('Решение принимает владелец героя.','player-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var member=room.members&&room.members[user.uid],proposal=member&&member.characterUpdateProposal;
          if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока недоступен.','character-missing');
          if(!proposal||proposal.kind!=='field-patch'||proposal.status!=='pending')throw roomError('Предложение уже обработано.','proposal-missing');
          var stamp=now(),resolution='';
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+user.uid),function(current){
            var live=current&&current.characterUpdateProposal,character=current&&current.character;
            if(!live||live.id!==proposal.id||live.kind!=='field-patch'||live.status!=='pending'){resolution='missing';return;}
            if(!accepted){
              current.characterUpdateProposal=Object.assign({},live,{status:'rejected',resolvedAt:stamp,resolvedBy:user.uid});
              resolution='rejected';return current;
            }
            var field=String(live.field||''),patch=normalizeCharacterFieldPatch(field,live.patchValue);
            if(patch===undefined||characterFieldPatchSignature(field,character[field])!==String(live.baseSignature||'')){
              current.characterUpdateProposal=Object.assign({},live,{status:'conflict',resolvedAt:stamp,resolvedBy:user.uid,conflictReason:'field-changed'});
              resolution='conflict';return current;
            }
            character[field]=patch;
            character.revision=Math.max(0,Number(character.revision)||0)+1;
            character.updatedAt=stamp;character.updatedBy=user.uid;character.source='gm-field-patch-approved';character.syncOperationId=live.id;
            current.character=character;
            current.characterUpdateProposal=Object.assign({},live,{status:'approved',resolvedAt:stamp,resolvedBy:user.uid,appliedCharacterRevision:character.revision});
            current.messages=Object.assign({},current.messages||{});
            current.messages[live.id+'-approved']={id:live.id+'-approved',uid:user.uid,kind:'character-update-approved',name:character.name||current.name||'Герой',portrait:character.portrait||'',text:'Принимает точечное обновление листа.',ts:stamp};
            resolution='approved';return current;
          }).then(function(result){
            if(!result||!result.committed)throw roomError('Предложение уже обработано.','proposal-missing');
            return firebase.update(roomRef(session.code),{updatedAt:stamp}).catch(function(){return null;}).then(function(){
              return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){
                var snapshot=api.getSnapshot();snapshot.characterPatchResolution=resolution;return snapshot;
              });
            });
          });
        });
      }).catch(function(error){
        if(error&&['player-only','room-not-found','character-missing','proposal-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmProposeSkillUpdate: function (memberUid, operation) {
      memberUid=String(memberUid||'').slice(0,128);operation=operation||{};
      var skillIndex=Math.max(0,Math.min(39,Math.floor(Number(operation.skillIndex)||0)));
      var patch=normalizeSkillUpdateValue(operation.patch),reason=String(operation.reason||'').trim().slice(0,1000);
      if(!memberUid)return Promise.reject(roomError('Сначала выберите героя.','member-required'));
      if(!patch.name)return Promise.reject(roomError('У навыка должно быть название.','skill-update-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Предлагать улучшения может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[memberUid];
          if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока пока недоступен.','character-missing');
          var proposalId='skill-update-'+now()+'-'+Math.random().toString(36).slice(2,8),abortCode='',stamp=now();
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+memberUid),function(current){
            var character=current&&current.character,skills=character&&Array.isArray(character.skills)?character.skills:null;
            if(!current||current.role!=='player'||!skills||!skills[skillIndex]){abortCode='skill-missing';return;}
            var existing=current.characterUpdateProposal;
            if(existing&&['pending','approved'].indexOf(existing.status)>=0){abortCode='proposal-pending';return;}
            var baseSkill=normalizeSkillUpdateValue(skills[skillIndex]),skillId=stableSkillId(skills[skillIndex],skillIndex);
            current.characterUpdateProposal={
              id:proposalId,
              kind:'skill-update',
              status:'pending',
              skillId:skillId,
              skillIndex:skillIndex,
              baseRevision:Math.max(0,Number(character.revision)||0),
              baseSignature:skillUpdateSignature(baseSkill),
              baseSkill:baseSkill,
              patch:patch,
              reason:reason,
              createdAt:stamp,
              createdBy:user.uid
            };
            current.messages=Object.assign({},current.messages||{});
            current.messages[proposalId]={
              id:proposalId,uid:memberUid,kind:'character-update',name:'Мир Зарготы',
              portrait:'',text:'Мастер предлагает улучшить навык «'+patch.name+'».',ts:stamp
            };
            return current;
          }).then(function(result){
            if(!result||!result.committed){
              if(abortCode==='skill-missing')throw roomError('Навык больше не найден в листе игрока.','skill-missing');
              if(abortCode==='proposal-pending')throw roomError('Предыдущее улучшение ещё ждёт решения игрока.','proposal-pending');
              throw roomError('Лист игрока изменился или недоступен.','character-missing');
            }
            return firebase.update(roomRef(session.code),{updatedAt:stamp}).catch(function(){return null;}).then(function(){
              return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
            });
          });
        });
      }).catch(function(error){
        if(error&&['member-required','master-only','room-not-found','character-missing','skill-missing','proposal-pending','skill-update-invalid'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveSkillUpdateProposal: function (accepted) {
      accepted=accepted===true;
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='player')throw roomError('Решить судьбу улучшения может только владелец героя.','player-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var member=room.members&&room.members[user.uid],proposal=member&&member.characterUpdateProposal;
          if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока недоступен.','character-missing');
          if(!proposal||proposal.kind!=='skill-update'||proposal.status!=='pending')throw roomError('Предложение уже обработано.','proposal-missing');
          var stamp=now(),resolution='',appliedCharacter=null;
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+user.uid),function(current){
            var live=current&&current.characterUpdateProposal,character=current&&current.character;
            if(!live||live.id!==proposal.id||live.status!=='pending'){resolution='missing';return;}
            if(!accepted){
              current.characterUpdateProposal=Object.assign({},live,{status:'rejected',resolvedAt:stamp,resolvedBy:user.uid});
              resolution='rejected';return current;
            }
            var skills=character&&Array.isArray(character.skills)?character.skills:null,index=Math.max(0,Math.min(39,Math.floor(Number(live.skillIndex)||0)));
            if(!skills||!skills[index]){
              current.characterUpdateProposal=Object.assign({},live,{status:'conflict',resolvedAt:stamp,resolvedBy:user.uid,conflictReason:'skill-missing'});
              resolution='conflict';return current;
            }
            var currentSkill=skills[index];
            if(stableSkillId(currentSkill,index)!==String(live.skillId||'')||skillUpdateSignature(currentSkill)!==String(live.baseSignature||'')){
              current.characterUpdateProposal=Object.assign({},live,{status:'conflict',resolvedAt:stamp,resolvedBy:user.uid,conflictReason:'skill-changed'});
              resolution='conflict';return current;
            }
            var nextSkills=skills.slice(),nextSkill=applySkillUpdatePatch(currentSkill,live.patch,live.skillId);
            nextSkills[index]=nextSkill;character.skills=nextSkills;
            character.revision=Math.max(0,Number(character.revision)||0)+1;
            character.updatedAt=stamp;character.updatedBy=user.uid;character.source='gm-skill-update-approved';character.syncOperationId=live.id;
            current.character=character;
            current.characterUpdateProposal=Object.assign({},live,{status:'approved',resolvedAt:stamp,resolvedBy:user.uid,appliedCharacterRevision:character.revision});
            current.messages=Object.assign({},current.messages||{});
            current.messages[live.id+'-approved']={id:live.id+'-approved',uid:user.uid,kind:'character-update-approved',name:character.name||current.name||'Герой',portrait:character.portrait||'',text:'Принимает улучшение навыка «'+String(live.patch&&live.patch.name||'Навык')+'».',ts:stamp};
            resolution='approved';appliedCharacter=character;return current;
          }).then(function(result){
            if(!result||!result.committed)throw roomError('Предложение уже обработано.','proposal-missing');
            return firebase.update(roomRef(session.code),{updatedAt:stamp}).catch(function(){return null;}).then(function(){
              return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){
                var snapshot=api.getSnapshot();snapshot.skillUpdateResolution=resolution;snapshot.skillUpdateCharacter=appliedCharacter;return snapshot;
              });
            });
          });
        });
      }).catch(function(error){
        if(error&&['player-only','room-not-found','character-missing','proposal-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    acknowledgeSkillUpdateProposal: function (proposalId, localStatus) {
      proposalId=String(proposalId||'').slice(0,160);
      localStatus=localStatus==='conflict'?'conflict':'saved';
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='player')return api.getSnapshot();
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var proposal=room.members&&room.members[user.uid]&&room.members[user.uid].characterUpdateProposal;
          if(!proposal||proposal.id!==proposalId||proposal.status!=='approved')return api.getSnapshot();
          return firebase.update(firebase.ref(db,'rooms/'+session.code+'/members/'+user.uid+'/characterUpdateProposal'),{
            status:localStatus==='saved'?'saved':'conflict',
            localStatus:localStatus,
            localSavedAt:now()
          }).then(function(){
            return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&error.code==='room-not-found')throw error;
        throw friendlyFirebaseError(error);
      });
    },

    adjustOwnAbilityUsage: function (operation) {
      operation=operation||{};
      var resourceKey=String(operation.resourceKey||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
      var delta=Number(operation.delta)<0?-1:1,name=String(operation.name||'способность').slice(0,120);
      var requestedMax=Math.max(0,Math.min(99,Math.floor(Number(operation.max)||0)));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='player')throw roomError('Изменять собственный кулдаун может только игрок.','player-only');
        if(!resourceKey||!requestedMax)throw roomError('У способности нет изменяемого ресурса.','ability-resource-invalid');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var member=room.members&&room.members[user.uid];if(!member||member.role!=='player'||!member.character)throw roomError('Лист игрока недоступен.','character-missing');
          var operationId='player-ability-'+now()+'-'+Math.random().toString(36).slice(2,7),appliedUsed=0,appliedMax=requestedMax,atBoundary=false;
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+user.uid+'/character'),function(current){
            if(!current)return;
            var usageResult=applyAbilityUsageDomainOperation(current.abilityUsage,resourceKey,{delta:delta,max:requestedMax,updatedAt:now(),updatedBy:user.uid});
            atBoundary=!usageResult.changed;appliedMax=usageResult.max;appliedUsed=usageResult.used;
            if(atBoundary)return;
            current.abilityUsage=usageResult.usage;
            current.revision=Math.max(0,Number(current.revision)||0)+1;
            current.updatedAt=now();current.updatedBy=user.uid;current.source='player-ability-resource';current.syncOperationId=operationId;
            return current;
          }).then(function(result){
            if(!result||!result.committed){
              if(atBoundary)throw roomError(delta<0?'Все заряды уже доступны.':'Все заряды уже потрачены.','ability-resource-boundary');
              throw roomError('Лист игрока изменился или недоступен. Повторите попытку.','character-missing');
            }
            var stamp=now(),messageId=operationId,text=(delta<0?'Возвращает заряд':'Отправляет в кулдаун')+' «'+name+'»: '+Math.max(0,appliedMax-appliedUsed)+' из '+appliedMax+' доступно.';
            var updates={updatedAt:stamp};updates['members/'+user.uid+'/messages/'+messageId]={id:messageId,uid:user.uid,kind:'world',name:member.character.name||member.name||'Герой',portrait:member.character.portrait||'',text:text,ts:stamp};
            return firebase.update(roomRef(session.code),updates).catch(function(){return null;}).then(function(){
              appendSyncEvent(result.snapshot&&result.snapshot.val?result.snapshot.val():member.character,'local→room','player-ability-resource','ack');
              return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
            });
          });
        });
      }).catch(function(error){
        if(error&&['player-only','room-not-found','character-missing','ability-resource-invalid','ability-resource-boundary'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmAdjustAbilityUsage: function (memberUid, operation) {
      memberUid=String(memberUid||'').slice(0,128);operation=operation||{};
      var resourceKey=String(operation.resourceKey||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
      var delta=Number(operation.delta)<0?-1:1,name=String(operation.name||'способность').slice(0,120);
      var requestedMax=Math.max(0,Math.min(99,Math.floor(Number(operation.max)||0)));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Ресурс способности может изменить только мастер.','master-only');
        if(!memberUid)throw roomError('Сначала выберите героя.','member-required');
        if(!resourceKey||!requestedMax)throw roomError('У способности нет изменяемого ресурса.','ability-resource-invalid');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[memberUid];if(!member||!member.character)throw roomError('Лист игрока недоступен.','character-missing');
          var operationId='gm-ability-'+now()+'-'+Math.random().toString(36).slice(2,7),appliedUsed=0,appliedMax=requestedMax,atBoundary=false;
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+memberUid+'/character'),function(current){
            if(!current)return;
            var usageResult=applyAbilityUsageDomainOperation(current.abilityUsage,resourceKey,{delta:delta,max:requestedMax,updatedAt:now(),updatedBy:user.uid});
            atBoundary=!usageResult.changed;appliedMax=usageResult.max;appliedUsed=usageResult.used;
            if(atBoundary)return;
            current.abilityUsage=usageResult.usage;
            current.revision=Math.max(0,Number(current.revision)||0)+1;
            current.updatedAt=now();current.updatedBy=user.uid;current.source='gm-ability-resource';current.syncOperationId=operationId;
            return current;
          }).then(function(result){
            if(!result||!result.committed){
              if(atBoundary)throw roomError(delta<0?'Все заряды уже доступны.':'Все заряды уже потрачены.','ability-resource-boundary');
              throw roomError('Лист игрока изменился или недоступен. Повторите попытку.','character-missing');
            }
            var stamp=now(),text='Мастер '+(delta<0?'возвращает':'расходует')+' заряд «'+name+'»: '+Math.max(0,appliedMax-appliedUsed)+' из '+appliedMax+' доступно.',updates={updatedAt:stamp};
            Object.keys(room.members||{}).forEach(function(uid){updates['members/'+uid+'/messages/'+operationId]={id:operationId,uid:user.uid,kind:'world',name:'Мир Зарготы',portrait:'',text:text,ts:stamp};});
            return firebase.update(roomRef(session.code),updates).catch(function(){return null;}).then(function(){
              appendSyncEvent(result.snapshot&&result.snapshot.val?result.snapshot.val():member.character,'master→room','gm-ability-resource','ack');
              return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
            });
          });
        });
      }).catch(function(error){
        if(error&&['master-only','member-required','room-not-found','character-missing','ability-resource-invalid','ability-resource-boundary'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmAdjustEntity: function (targetRef, operation) {
      targetRef=targetRef||{};operation=operation||{};
      var tokenId=String(targetRef.tokenId||'').slice(0,120),memberUid=String(targetRef.memberUid||'').slice(0,128),kind=String(operation.kind||'');
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Ручной пульт доступен только мастеру.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var sceneTokens=room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[],sceneIndex=sceneTokens.findIndex(function(token){return token&&String(token.id)===tokenId;}),sceneToken=sceneIndex>=0?sceneTokens[sceneIndex]:null;
          if(!memberUid&&sceneToken&&sceneToken.memberUid)memberUid=String(sceneToken.memberUid);
          var member=memberUid&&room.members&&room.members[memberUid],combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[],combatIndex=order.findIndex(function(entry){return entry&&((tokenId&&String(entry.tokenId)===tokenId)||(memberUid&&String(entry.uid)===memberUid));}),entry=combatIndex>=0?Object.assign({},order[combatIndex]):null;
          if(!sceneToken&&!member&&!entry)throw roomError('Сначала выберите жетон или героя на сцене.','entity-missing');
          var source=entry||(member&&member.character)||sceneToken||{},name=String(source.name||member&&member.character&&member.character.name||member&&member.name||'Цель').slice(0,80),hpMax=Math.max(0,Number(source.hpMax)||0),hp=Math.max(0,Number(source.hp==null?source.hpCur:source.hp)||0),tempHp=Math.max(0,Number(source.tempHp)||0),statuses=Array.isArray(source.statuses)?source.statuses.slice(0,23):[],statusEffects=Array.isArray(source.statusEffects)?source.statusEffects.slice(0,40):[],tempEffects=Array.isArray(source.tempEffects)?source.tempEffects.slice(0,80):(member&&member.character&&Array.isArray(member.character.tempEffects)?member.character.tempEffects.slice(0,80):[]),zeroHp=source.zeroHp&&typeof source.zeroHp==='object'?Object.assign({},source.zeroHp):(member&&member.character&&member.character.deathSaves&&typeof member.character.deathSaves==='object'?Object.assign({},member.character.deathSaves):null);
          var injurySource=Array.isArray(source.injuries)?source.injuries:(member&&member.character&&Array.isArray(member.character.injuries)?member.character.injuries:[]),injuries=injurySource.slice(0,4),baseHpMax=Math.max(0,Number(source.baseHpMax||source.hpMax)||0),statusBaseHpMax=Math.max(0,Number(source.statusBaseHpMax)||0),gmNotes=String(source.gmNotes!=null?source.gmNotes:sceneToken&&sceneToken.gmNotes||'').slice(0,2400),gmReminders=Array.isArray(source.gmReminders)?source.gmReminders.slice(0,16):Array.isArray(sceneToken&&sceneToken.gmReminders)?sceneToken.gmReminders.slice(0,16):[];
          if(injuries.length&&baseHpMax)hpMax=Math.max(1,Math.floor(baseHpMax*(100-injuryPenaltyPercent(injuries))/100));
          var beforeHp=hp,amount=Math.max(0,Math.min(9999,Math.floor(Number(operation.amount)||0))),text='',statusKey='',statusEnabled=null,statusLabel='',statusVisibility='public',vitalsResult=null,statusResult=null,injuryResult=null,injuryAction='',injuryIndex=-1,inventoryResult=null;
          if(kind==='inventory'){
            if(memberUid)throw roomError('Инвентарь героя изменяется через Сумку героя.','adjust-invalid');
            var equipmentRules=w.ZargotaEquipmentRules;if(!equipmentRules||typeof equipmentRules.applyCreatureInventory!=='function')throw roomError('Модуль экипировки недоступен.','adjust-invalid');
            var inventoryOperation={action:String(operation.action||''),itemId:String(operation.itemId||'').slice(0,160),index:Math.max(0,Math.floor(Number(operation.index)||0)),usedAt:now()};
            if(inventoryOperation.action==='add')inventoryOperation.item=sessionInventoryItems([operation.item],1)[0];
            inventoryResult=equipmentRules.applyCreatureInventory(source,inventoryOperation);
            if(!inventoryResult.ok)throw roomError(inventoryResult.error==='charges-empty'?'Заряды предмета закончились.':inventoryResult.error==='inventory-limit'?'В инвентаре существа уже 40 предметов.':inventoryResult.error==='slot-incompatible'?'Предмет нельзя экипировать в этот слот.':'Предмет больше не найден.','adjust-invalid');
            source=inventoryResult.source;hpMax=Math.max(1,Number(source.hpMax)||1);hp=Math.max(0,Number(source.hp==null?source.hpCur:source.hp)||0);name=String(source.name||name).slice(0,80);
            var inventoryItemName=String(inventoryResult.item&&inventoryResult.item.name||'Предмет').slice(0,80),inventoryVerb=inventoryResult.action==='add'?'добавляет':inventoryResult.action==='remove'?'удаляет':inventoryResult.action==='equip'?'меняет экипировку':'использует';text='Мастер '+inventoryVerb+' «'+inventoryItemName+'» у '+name+'.';
          }else if(kind==='damage'){
            if(!amount)throw roomError('Укажите урон больше нуля.','adjust-invalid');
            vitalsResult=applyVitalsDomainOperation({hp:hp,hpMax:hpMax,tempHp:tempHp},{damage:amount});hp=vitalsResult.hp;tempHp=vitalsResult.tempHp;text='Мастер наносит '+name+' '+amount+' урона'+(vitalsResult.absorbed?' ('+vitalsResult.absorbed+' поглощено временными HP)':'')+'.';
          }else if(kind==='heal'){
            if(!amount)throw roomError('Укажите лечение больше нуля.','adjust-invalid');
            vitalsResult=applyVitalsDomainOperation({hp:hp,hpMax:hpMax,tempHp:tempHp},{heal:amount});hp=vitalsResult.hp;tempHp=vitalsResult.tempHp;text='Мастер восстанавливает '+name+' '+amount+' HP.';
          }else if(kind==='temp-hp'){
            vitalsResult=applyVitalsDomainOperation({hp:hp,hpMax:hpMax,tempHp:tempHp},{setTempHp:amount});hp=vitalsResult.hp;tempHp=vitalsResult.tempHp;text='Мастер устанавливает '+name+' временные HP: '+tempHp+'.';
          }else if(kind==='status'){
            statusKey=String(operation.statusKey||'').toLowerCase();if(!/^[a-z0-9_-]{1,40}$/.test(statusKey))throw roomError('Выберите корректный эффект.','adjust-invalid');
            var active=statuses.some(function(status){return String(typeof status==='string'?status:status&&(status.statusKey||status.key||status.id)||'').toLowerCase()===statusKey;});
            var enable=operation.enable==null?!active:!!operation.enable;
            statusEnabled=enable;statusLabel=String(operation.label||statusKey).slice(0,60);
            var previousEffect=statusEffects.filter(function(effect){return effect&&String(effect.statusKey||effect.key||'').toLowerCase()===statusKey;})[0]||null;
            var normalizedEffect=enable?normalizeStatusEffectInput(operation.effect,statusKey,statusLabel):null;
            statusVisibility=(normalizedEffect||previousEffect)&&String((normalizedEffect||previousEffect).visibility)==='gm'?'gm':'public';
            statusResult=applyStatusDomainOperation({statuses:statuses,statusEffects:statusEffects},{statusKey:statusKey,enable:enable,effect:normalizedEffect});statuses=statusResult.statuses;statusEffects=statusResult.statusEffects;
            var exhaustionAfter=combatStatusLevel({statuses:statuses,statusEffects:statusEffects},'exhausted');
            if(exhaustionAfter>=4){if(!statusBaseHpMax)statusBaseHpMax=Math.max(1,hpMax);hpMax=Math.max(1,Math.floor(statusBaseHpMax/2));hp=Math.min(hp,hpMax);}
            else if(statusBaseHpMax){hpMax=statusBaseHpMax;statusBaseHpMax=0;}
            tempEffects=tempEffects.filter(function(effect){return !(effect&&effect.type==='status'&&normalizeCombatStatusKey(effect)===statusKey);});
            if(enable){text='Мастер назначает '+name+' эффект «'+statusLabel+'».';}else{text='Мастер снимает с '+name+' эффект «'+statusLabel+'».';}
          }else if(kind==='life-state'){
            var lifeState=['active','defeated','dead'].indexOf(String(operation.state||''))>=0?String(operation.state):'';
            if(!lifeState)throw roomError('Выберите состояние сущности.','adjust-invalid');
            statuses=statuses.filter(function(status){return normalizeCombatStatusKey(status)!=='dead';});
            statusEffects=statusEffects.filter(function(effect){return normalizeCombatStatusKey(effect)!=='dead';});
            if(lifeState==='active'){
              hp=Math.min(hpMax||1,Math.max(1,hp));zeroHp=null;text=name+' снова в строю.';
            }else{
              hp=0;tempHp=0;zeroHp=combatZeroHpState(zeroHp,'gm-life-state',now());zeroHp.pending=false;zeroHp.state=lifeState==='dead'?'dead':'stabilized';zeroHp.gmOutcome=lifeState==='dead'?(memberUid?'death':'creature-death'):(memberUid?'stabilized':'creature-spared');zeroHp.unconscious=lifeState==='defeated';zeroHp.updatedAt=now();text=lifeState==='dead'?name+' отмечен как труп.':name+' отмечен как сражённый.';
            }
          }else if(kind==='injury'){
            injuryAction=operation.action==='remove'?'remove':'add';
            if(injuryAction==='add'){
              if(injuries.length>=4)throw roomError('У сущности уже четыре тяжёлые травмы.','injury-limit');
              var rawInjury=operation.injury&&typeof operation.injury==='object'?operation.injury:{},roll=Math.max(1,Math.min(20,Math.floor(Number(rawInjury.roll)||0)));
              if(!roll)throw roomError('Выберите результат таблицы d20.','adjust-invalid');
              injuryResult={
                id:String(rawInjury.id||('inj-'+now())).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80),
                roll:roll,key:String(rawInjury.key||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,60),
                icon:String(rawInjury.icon||'✦').slice(0,8),iconPath:/^images\/vtt-injuries\/[a-z0-9-]+\.png$/.test(String(rawInjury.iconPath||''))?String(rawInjury.iconPath):'',name:String(rawInjury.name||'Тяжёлая травма').slice(0,80),
                severity:String(rawInjury.severity||'Тяжёлая').slice(0,30),effect:String(rawInjury.effect||'').slice(0,360),
                hpPenaltyPct:Math.max(0,Math.min(10,rawInjury.hpPenaltyPct==null?10:Number(rawInjury.hpPenaltyPct)||0)),treatment:String(rawInjury.treatment||'').slice(0,360),note:String(rawInjury.note||'').slice(0,240),
                createdAt:Math.max(0,Number(rawInjury.createdAt)||now()),source:'gm-d20'
              };
              injuries.push(injuryResult);text='Мастер назначает '+name+' тяжёлую травму «'+injuryResult.name+'» (d20: '+injuryResult.roll+').';
            }else{
              var removeId=String(operation.injuryId||''),requestedIndex=Math.floor(Number(operation.injuryIndex));
              injuryIndex=injuries.findIndex(function(injury){return removeId&&String(injury&&injury.id||'')===removeId;});
              if(injuryIndex<0&&requestedIndex>=0&&requestedIndex<injuries.length)injuryIndex=requestedIndex;
              if(injuryIndex<0)throw roomError('Травма больше не найдена.','injury-missing');
              injuryResult=injuries[injuryIndex];injuries.splice(injuryIndex,1);text='Мастер снимает с '+name+' травму «'+String(injuryResult&&injuryResult.name||'Травма').slice(0,80)+'».';
            }
            hpMax=baseHpMax?Math.max(1,Math.floor(baseHpMax*(100-injuryPenaltyPercent(injuries))/100)):hpMax;
            hp=Math.min(hp,hpMax||hp);
          }else if(kind==='notes'){
            gmNotes=String(operation.noteText||'').slice(0,2400);
          }else if(kind==='reminder'){
            var reminderAction=['add','toggle','remove'].indexOf(operation.action)>=0?operation.action:'',reminderId=String(operation.reminderId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80),reminderIndex=gmReminders.findIndex(function(item){return item&&String(item.id||'')===reminderId;});
            if(reminderAction==='add'){
              var reminderText=String(operation.text||'').trim().slice(0,180);
              if(!reminderText||gmReminders.length>=16)throw roomError(gmReminders.length>=16?'У существа уже 16 напоминаний.':'Введите текст напоминания.','adjust-invalid');
              gmReminders.push({id:reminderId||('rem-'+now()),text:reminderText,done:false,createdAt:now()});
            }else if(reminderAction==='toggle'&&reminderIndex>=0)gmReminders[reminderIndex]=Object.assign({},gmReminders[reminderIndex],{done:!gmReminders[reminderIndex].done});
            else if(reminderAction==='remove'&&reminderIndex>=0)gmReminders.splice(reminderIndex,1);
            else throw roomError('Напоминание больше не найдено.','adjust-invalid');
          }else throw roomError('Неизвестное действие пульта.','adjust-invalid');
          var updates={},stamp=now();
          function writeToken(path){if(kind==='damage'||kind==='heal'||kind==='temp-hp'){updates[path+'/hp']=hp;updates[path+'/tempHp']=tempHp;}else if(kind==='life-state'){updates[path+'/hp']=hp;updates[path+'/tempHp']=tempHp;updates[path+'/zeroHp']=zeroHp;updates[path+'/statuses']=statuses;updates[path+'/statusEffects']=statusEffects;}else if(kind==='injury'){updates[path+'/injuries']=injuries;updates[path+'/hp']=hp;updates[path+'/hpMax']=hpMax;if(baseHpMax)updates[path+'/baseHpMax']=baseHpMax;}else if(kind==='inventory'){['inventoryItems','equipmentBonuses','weaponProfiles','hp','hpMax','ac','initiative','speed','stats','economy'].forEach(function(field){if(source[field]!==undefined)updates[path+'/'+field]=source[field];});}else if(kind==='notes'||kind==='reminder'){updates[path+'/gmNotes']=gmNotes;updates[path+'/gmReminders']=gmReminders;}else{updates[path+'/statuses']=statuses;updates[path+'/statusEffects']=statusEffects;updates[path+'/tempEffects']=tempEffects;if(kind==='status'){updates[path+'/hp']=hp;updates[path+'/hpMax']=hpMax;updates[path+'/statusBaseHpMax']=statusBaseHpMax||null;}}}
          if(sceneIndex>=0)writeToken('scene/tokens/'+sceneIndex);
          Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,index){if(token&&String(token.id)===tokenId)writeToken('zones/'+zoneId+'/tokens/'+index);});});
          if(entry){if(kind==='damage'||kind==='heal'||kind==='temp-hp'){entry.hp=hp;entry.tempHp=tempHp;if(kind==='damage'||kind==='heal')syncCombatZeroHp(entry,beforeHp,'gm-adjust',stamp);}else if(kind==='life-state'){entry.hp=hp;entry.tempHp=tempHp;entry.zeroHp=zeroHp;entry.statuses=statuses;entry.statusEffects=statusEffects;entry.skipRounds=operation.state!=='active';entry.deadRoundOverride=false;entry.skipRoundsUpdatedAt=stamp;entry.skipRoundsUpdatedBy=user.uid;}else if(kind==='injury'){entry.injuries=injuries;entry.hp=hp;entry.hpMax=hpMax;if(baseHpMax)entry.baseHpMax=baseHpMax;}else if(kind==='inventory'){entry=Object.assign(entry,source);}else if(kind==='notes'||kind==='reminder'){entry.gmNotes=gmNotes;entry.gmReminders=gmReminders;}else{entry.statuses=statuses;entry.statusEffects=statusEffects;entry.tempEffects=tempEffects;if(kind==='status'){entry.hp=hp;entry.hpMax=hpMax;entry.statusBaseHpMax=statusBaseHpMax||null;}}order[combatIndex]=entry;updates['combat/order']=order;updates['combat/updatedAt']=stamp;}
          gmAdjustEventSequence=(gmAdjustEventSequence+1)%1679616;
          var eventId='gm-adjust-'+stamp+'-'+gmAdjustEventSequence.toString(36)+'-'+Math.random().toString(36).slice(2,7);
          if(member&&kind!=='notes'&&kind!=='reminder'){
            if(kind==='damage'||kind==='heal'||kind==='temp-hp'){updates['members/'+memberUid+'/character/hpCur']=hp;updates['members/'+memberUid+'/character/tempHp']=tempHp;if(entry)updates['members/'+memberUid+'/character/deathSaves']=entry.zeroHp||null;}else if(kind==='life-state'){updates['members/'+memberUid+'/character/hpCur']=hp;updates['members/'+memberUid+'/character/tempHp']=tempHp;updates['members/'+memberUid+'/character/deathSaves']=zeroHp;updates['members/'+memberUid+'/character/statuses']=statuses;updates['members/'+memberUid+'/character/statusEffects']=statusEffects;}else if(kind==='injury'){updates['members/'+memberUid+'/character/injuries']=injuries;updates['members/'+memberUid+'/character/hpCur']=hp;updates['members/'+memberUid+'/character/hpMax']=hpMax;if(baseHpMax)updates['members/'+memberUid+'/character/baseHpMax']=baseHpMax;}else{updates['members/'+memberUid+'/character/statuses']=statuses;updates['members/'+memberUid+'/character/statusEffects']=statusEffects;updates['members/'+memberUid+'/character/tempEffects']=tempEffects;if(kind==='status'){updates['members/'+memberUid+'/character/hpCur']=hp;updates['members/'+memberUid+'/character/hpMax']=hpMax;updates['members/'+memberUid+'/character/statusBaseHpMax']=statusBaseHpMax||null;}}
            updates['members/'+memberUid+'/character/revision']=firebase.increment(1);
            updates['members/'+memberUid+'/character/updatedAt']=stamp;updates['members/'+memberUid+'/character/updatedBy']=user.uid;
            updates['members/'+memberUid+'/character/source']='gm-adjust-'+kind;updates['members/'+memberUid+'/character/syncOperationId']=eventId;
          }
          if(kind!=='notes'&&kind!=='reminder'){
            var event={id:eventId,kind:kind==='heal'?'gm-heal':kind==='damage'?'gm-damage':kind==='temp-hp'?'gm-temp-hp':kind==='injury'?'gm-injury':kind==='life-state'?'gm-life-state':kind==='inventory'?'gm-inventory':'gm-status',name:'Мир Зарготы',text:text,visibility:kind==='status'?statusVisibility:'public',targetKey:entry&&entry.key||'',targetTokenId:tokenId,targetUid:memberUid,amount:amount,hp:hp,tempHp:tempHp,statuses:statuses,lifeState:kind==='life-state'?String(operation.state||''):'',statusKey:statusKey,statusLabel:statusLabel,statusEnabled:statusEnabled,statusEffect:kind==='status'&&statusEnabled?statusEffects.filter(function(effect){return effect&&effect.statusKey===statusKey;})[0]||null:null,injuries:kind==='injury'?injuries:null,injury:kind==='injury'?injuryResult:null,injuryAction:injuryAction,item:kind==='inventory'&&inventoryResult?inventoryResult.item:null,inventoryAction:kind==='inventory'?String(operation.action||''):'',ts:stamp};
            if((kind==='damage'||kind==='heal'||kind==='temp-hp')&&operation.revealToPlayers===false)event.visibility='gm';
            updates.manualEvent=event;
            if(combat&&combat.active)updates.combatEvent=event;else if(event.visibility!=='gm')Object.keys(room.members||{}).forEach(function(uid){updates['members/'+uid+'/messages/'+event.id]={id:event.id,uid:user.uid,kind:'world',name:'Мир Зарготы',portrait:'',text:text,ts:stamp};});
          }
          updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','entity-missing','adjust-invalid','injury-limit','injury-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    gmAdvanceWorldTime: function (operation) {
      operation=operation&&typeof operation==='object'?operation:{};
      var deltaMinutes=Math.floor(Number(operation.deltaMinutes)||0);
      var operationId=String(operation.operationId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
      if(!operationId)return Promise.reject(roomError('Не удалось определить операцию времени.','world-time-operation-invalid'));
      if(deltaMinutes<1||deltaMinutes>525600)return Promise.reject(roomError('Можно продвинуть время от 1 минуты до 365 дней.','world-time-delta-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Временем комнаты управляет только мастер.','master-only');
        var duplicate=false,summary=null,authorityMismatch=false,roomTarget=roomRef(session.code);
        appendOperationEvent('world-time',operationId,'started',{kind:'advance',name:String(deltaMinutes)});
        return firebase.runTransaction(roomTarget,function(room){
          if(!room)return;
          if(room.masterUid!==user.uid){authorityMismatch=true;return;}
          var result=advanceRoomWorldTimeState(room,deltaMinutes,operationId,user.uid,now());
          duplicate=result.duplicate;summary=result;
          return result.room;
        }).then(function(result){
          if(!result||!result.committed){
            if(authorityMismatch)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
            throw roomError('Комната изменилась или больше недоступна. Повторите попытку.','room-not-found');
          }
          appendOperationEvent('world-time',operationId,duplicate?'duplicate':'ack',{
            kind:'advance',name:String(deltaMinutes),result:duplicate?'already-applied':String(summary&&summary.afterMinutes||0)
          });
          return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){
        appendOperationEvent('world-time',operationId,'failed',{kind:'advance',name:String(deltaMinutes)},error);
        if(error&&['world-time-operation-invalid','world-time-delta-invalid','master-only','room-not-found'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmSetWorldClock: function (operation) {
      operation=operation&&typeof operation==='object'?operation:{};
      var targetTotalMinutes=Math.floor(Number(operation.targetTotalMinutes));
      var displayMode=operation.displayMode==='exact'?'exact':'phase';
      var operationId=String(operation.operationId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
      if(!operationId)return Promise.reject(roomError('Не удалось определить операцию календаря.','world-clock-operation-invalid'));
      if(!Number.isFinite(targetTotalMinutes)||targetTotalMinutes<0||targetTotalMinutes>525600000)return Promise.reject(roomError('Дата выходит за пределы календаря.','world-clock-target-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Календарём комнаты управляет только мастер.','master-only');
        var duplicate=false,summary=null,authorityMismatch=false,roomTarget=roomRef(session.code);
        appendOperationEvent('world-clock-set',operationId,'started',{kind:'set',name:String(targetTotalMinutes)});
        return firebase.runTransaction(roomTarget,function(room){
          if(!room)return;
          if(room.masterUid!==user.uid){authorityMismatch=true;return;}
          var result=setRoomWorldClockState(room,targetTotalMinutes,displayMode,operationId,user.uid,now());
          duplicate=result.duplicate;summary=result;return result.room;
        }).then(function(result){
          if(!result||!result.committed){
            if(authorityMismatch)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
            throw roomError('Комната изменилась или больше недоступна. Повторите попытку.','room-not-found');
          }
          appendOperationEvent('world-clock-set',operationId,duplicate?'duplicate':'ack',{kind:'set',name:displayMode,result:String(summary&&summary.afterMinutes||0)});
          return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){
        appendOperationEvent('world-clock-set',operationId,'failed',{kind:'set',name:displayMode},error);
        if(error&&['world-clock-operation-invalid','world-clock-target-invalid','master-only','room-not-found'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmPulseWorldClock: function (durationMs) {
      durationMs=Math.max(3000,Math.min(30000,Math.floor(Number(durationMs)||10000)));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Показывать время игрокам может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var stamp=now(),pulse={
            id:'world-clock-pulse-'+stamp+'-'+Math.random().toString(36).slice(2,7),
            ts:stamp,
            expiresAt:stamp+durationMs,
            createdBy:user.uid
          };
          return firebase.update(roomRef(session.code),{worldClockPulse:pulse,updatedAt:stamp}).then(function(){
            return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&['master-only','room-not-found'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmSetWorldClockWidget: function (mode) {
      mode=mode==='brief'?'brief':'always';
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Видимостью часов управляет только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var stamp=now(),clock=normalizeWorldClock(room.worldClock);
          return firebase.update(roomRef(session.code),{worldClock:Object.assign({},clock,{widgetMode:mode,updatedAt:stamp,updatedBy:user.uid}),updatedAt:stamp}).then(function(){
            return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&['master-only','room-not-found'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmBroadcastVisual: function (targetRef, visual) {
      targetRef=targetRef||{};visual=visual||{};
      var tokenId=String(targetRef.tokenId||'').slice(0,120),memberUid=String(targetRef.memberUid||'').slice(0,128);
      var type=['particle','animation','scene'].indexOf(visual.type)>=0?visual.type:'particle';
      var intensity=['soft','normal','strong'].indexOf(visual.intensity)>=0?visual.intensity:'normal';
      var allowed={
        particle:['embers','frost','healing','shadow','poison','blood','arcane','lightning'],
        animation:['shake','pulse','levitate','blink','impact','dissolve'],
        scene:['flash','darkness','tremor','focus','storm','holy']
      };
      var effect=String(visual.effect||'').toLowerCase();
      if(allowed[type].indexOf(effect)<0)return Promise.reject(roomError('Выберите доступный визуальный эффект.','visual-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Визуальные эффекты запускает только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          if(type!=='scene'){
            var sceneToken=(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).some(function(token){return token&&String(token.id)===tokenId;});
            var member=memberUid&&room.members&&room.members[memberUid];
            var combatEntry=(room.combat&&Array.isArray(room.combat.order)?room.combat.order:[]).some(function(entry){return entry&&((tokenId&&String(entry.tokenId)===tokenId)||(memberUid&&String(entry.uid)===memberUid));});
            if(!sceneToken&&!member&&!combatEntry)throw roomError('Для этого эффекта выберите жетон на сцене.','entity-missing');
          }
          var stamp=now(),event={
            id:'gm-visual-'+stamp+'-'+Math.random().toString(36).slice(2,7),
            kind:'gm-visual',type:type,effect:effect,intensity:intensity,
            targetTokenId:tokenId,targetUid:memberUid,createdBy:user.uid,ts:stamp
          };
          return firebase.update(roomRef(session.code),{visualEvent:event,updatedAt:stamp}).then(function(){
            return refreshRoom(session.code).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&['visual-invalid','master-only','room-not-found','entity-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    gmBroadcastCue: function (recipientUids, value) {
      recipientUids=(Array.isArray(recipientUids)?recipientUids:[recipientUids]).map(function(uid){return String(uid||'').slice(0,160);}).filter(Boolean).filter(function(uid,index,list){return list.indexOf(uid)===index;}).slice(0,12);
      value=value&&typeof value==='object'?value:{};
      if(!tabCanWrite())return Promise.reject(roomError('Эта вкладка работает только для просмотра. Передайте управление ей перед показом.','tab-read-only'));
      if(!recipientUids.length)return Promise.reject(roomError('Выберите хотя бы одного игрока.','member-required'));
      var name=String(value.name||'').trim().slice(0,120);
      var title=String(value.title||name||'Оповещение мастера').trim().slice(0,180);
      var body=String(value.body||'').trim().slice(0,4000);
      var imageSrc=String(value.imageSrc||'').trim();
      var audioSrc=String(value.audioSrc||'').trim().replace(/^data:video\/mp4(?=;base64,)/i,'data:audio/mp4');
      var durationMs=[0,5000,8000,15000,30000].indexOf(Number(value.durationMs))>=0?Number(value.durationMs):8000;
      if(!name)name=title;
      if(!title&&!body&&!imageSrc&&!audioSrc)return Promise.reject(roomError('Добавьте текст, изображение или звук.','cue-empty'));
      if(imageSrc.length>450000)return Promise.reject(roomError('Изображение слишком большое для показа.','cue-image-large'));
      if(audioSrc.length>1500000)return Promise.reject(roomError('Звук слишком большой для показа. Используйте короткий файл или ссылку.','cue-audio-large'));
      if(imageSrc&&!/^(?:https?:|data:image\/(?:png|jpe?g|webp);base64,|images\/|assets\/|\.?\.?\/)/i.test(imageSrc))return Promise.reject(roomError('Укажите безопасную ссылку или файл изображения.','cue-image-invalid'));
      if(audioSrc&&!/^(?:https?:|data:audio\/(?:mpeg|mp3|ogg|wav|webm|mp4|aac|x-m4a);base64,|audio\/|assets\/|\.?\.?\/)/i.test(audioSrc))return Promise.reject(roomError('Укажите безопасную ссылку или аудиофайл.','cue-audio-invalid'));
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session||session.role!=='master')throw roomError('Заготовки показывает только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var targets=recipientUids.filter(function(uid){var member=room.members&&room.members[uid];return member&&member.role==='player';});
          if(!targets.length)throw roomError('Выбранные игроки уже вышли из комнаты.','member-required');
          var stamp=now(),event={
            id:'gm-cue-'+stamp+'-'+Math.random().toString(36).slice(2,9),kind:'gm-cue',
            name:name,title:title,body:body,imageSrc:imageSrc,audioSrc:audioSrc,
            recipientUids:targets,durationMs:durationMs,createdBy:user.uid,createdAt:stamp,
            expiresAt:stamp+Math.max(durationMs||300000,120000)
          };
          return firebase.update(roomRef(session.code),{cueEvent:event,updatedAt:stamp}).then(function(){
            return refreshRoom(session.code).catch(function(){return currentRoom;}).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(error&&['tab-read-only','member-required','cue-empty','cue-image-large','cue-audio-large','cue-image-invalid','cue-audio-invalid','master-only','room-not-found'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    configurePendingCombatDamage: function (options) {
      options=options&&typeof options==='object'?options:{};
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Управлять текущей атакой может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,pending=combat&&combat.pendingDamage;
          if(!combat||!combat.active||!pending)throw roomError('Сейчас нет атаки, ожидающей урон.','combat-damage-missing');
          var stamp=now(),updates={},order=Array.isArray(combat.order)?combat.order.slice():[],attackerIndex=order.findIndex(function(entry){return entry&&String(entry.key||'')===String(pending.attackerKey||'');}),attacker=attackerIndex>=0?Object.assign({},order[attackerIndex]):null;
          if(options.cancel===true){
            if(attacker){attacker.economy=Object.assign({long:1,short:1,reaction:1},attacker.economy||{});attacker.economy.long=Math.max(1,Number(attacker.economy.long)||0);order[attackerIndex]=attacker;updates['combat/order']=order;}
            updates['combat/pendingDamage']=null;updates['combat/updatedAt']=stamp;
            if(pending.attackerUid&&room.members&&room.members[pending.attackerUid]&&room.members[pending.attackerUid].actionRequest){updates['members/'+pending.attackerUid+'/actionRequest/status']='cancelled';updates['members/'+pending.attackerUid+'/actionRequest/stage']='cancelled-by-master';updates['members/'+pending.attackerUid+'/actionRequest/resolvedAt']=stamp;}
            updates.combatEvent={id:'combat-action-cancel-'+stamp,kind:'combat',name:'Гейм-мастер',text:'Текущая атака отменена. Долгое действие возвращено.',ts:stamp};
          }else{
            var count=Math.max(0,Math.min(8,Math.floor(Number(options.bonusDiceCount)||0))),sides=[4,6,8,10,12,20].indexOf(Number(options.bonusDieSides))>=0?Number(options.bonusDieSides):0;if(!sides)count=0;
            updates['combat/pendingDamage/bonusDiceCount']=count;updates['combat/pendingDamage/bonusDieSides']=sides;updates['combat/updatedAt']=stamp;
            if(pending.attackerUid&&room.members&&room.members[pending.attackerUid]&&room.members[pending.attackerUid].actionRequest){updates['members/'+pending.attackerUid+'/actionRequest/details/bonusDiceCount']=count;updates['members/'+pending.attackerUid+'/actionRequest/details/bonusDieSides']=sides;}
          }
          updates.updatedAt=stamp;return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-damage-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    resolveCombatAttack: function (targetKey, options, participantKey) {
      options = options || {}; targetKey = String(targetKey || '').slice(0, 160); participantKey = String(participantKey || '').slice(0, 160);
      return ensureReady().then(function (user) {
        var session = readSession(); if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        if(session.role!=='master')throw roomError('Результат атаки применяет гейм-мастер.','master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length)throw roomError('Сейчас нет активного боя.','combat-missing');
          var operationStamp=now(),attackOperationId=String(options.hitOperationId||options.operationId||('combat-hit-'+operationStamp+'-'+Math.random().toString(36).slice(2,8))).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
          var attackOperation=beginCombatActionOperation(combat,attackOperationId,operationStamp,user.uid,'hit');
          if(attackOperation.duplicate){currentRoom=room;emit();return api.getSnapshot();}
          combat=attackOperation.combat;order=Array.isArray(combat.order)?combat.order.slice():order;
          if(combat.pendingDamage)throw roomError('Сначала завершите ожидающий бросок урона.','combat-damage-required');
          var pendingPrepared=combat.pendingPreparedAction&&typeof combat.pendingPreparedAction==='object'?combat.pendingPreparedAction:null;
          var preparedExecutionId=String(options.preparedExecutionId||''),preparedAttack=!!(pendingPrepared&&preparedExecutionId&&String(pendingPrepared.id||'')===preparedExecutionId&&String(pendingPrepared.participantKey||'')===participantKey&&['ranged-attack','melee-attack'].indexOf(String(pendingPrepared.actionKind||''))>=0);
          var turnIndex=Math.max(0,Math.min(order.length-1,Number(combat.turnIndex)||0)),attackerIndex=participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):turnIndex;
          if(attackerIndex<0||(!preparedAttack&&attackerIndex!==turnIndex))throw roomError('Атаковать можно только в свой ход.','combat-not-turn');
          var preliminaryAttacker=combatEntryWithRoomStatuses(room,Object.assign({},order[attackerIndex]));
          var confusion=combatConfusionTarget(room,order,attackerIndex,targetKey);
          if(confusion.triggered)targetKey=confusion.targetKey;
          var targetIndex=order.findIndex(function(entry){return entry&&entry.key===targetKey;});
          if(targetIndex<0||targetIndex===attackerIndex)throw roomError('Выберите другую цель.','combat-target-invalid');
          var attacker=preliminaryAttacker,target=combatEntryWithRoomStatuses(room,Object.assign({},order[targetIndex]));
          if(Number(attacker.hp==null?attacker.hpMax:attacker.hp)<=0)throw roomError('Участник с 0 HP ожидает решения мастера и не может атаковать.','combat-zero-hp');
          if(Number(target.hp==null?target.hpMax:target.hp)<=0)throw roomError('Цель уже сражена. Выберите другую цель.','combat-target-down');
          var restrictions=combatRestrictions(attacker),economy=Object.assign({long:1,short:1,reaction:1},attacker.economy||{});
          if(restrictions.blocked.long)throw roomError(restrictions.reasons[0]||'Текущее состояние запрещает атаку.','combat-status-blocked');
          if(!preparedAttack&&Number(economy.long||0)<1)throw roomError('Долгое действие уже израсходовано.','combat-action-spent');
          var profiles=combatWeaponProfiles(attacker),weaponId=String(preparedAttack&&pendingPrepared.automationKey===RETALIATION_SPIKE_AUTOMATION?pendingPrepared.weaponId:options.weaponId||''),weapon=profiles.filter(function(item){return item&&String(item.id)===weaponId;})[0]||profiles[0];
          var attackerOverride=attacker.gmCombatOverride&&typeof attacker.gmCombatOverride==='object'?attacker.gmCombatOverride:{},targetOverride=target.gmCombatOverride&&typeof target.gmCombatOverride==='object'?target.gmCombatOverride:{};
          if(attackerOverride.weaponDisabled&&String(weapon.id||'')!=='unarmed')throw roomError('Мастер временно отключил оружие этого участника. Выберите безоружный удар.','combat-weapon-disabled');
          var distance=combatEntryDistance(room,attacker,target),rangeCells=Math.max(0,combatRangeCells(weapon.range||'1 клетка')+(combatWeaponIsRanged(weapon)?combatLearningRangePenalty(attacker,combat):0)),rangeOverride=options.rangeOverride===true;
          if(distance!=null&&distance>rangeCells&&!rangeOverride)throw roomError('Цель слишком далеко: '+distance+' кл., дальность оружия '+rangeCells+' кл.','combat-target-range');
          var statKey=['str','dex','int','cha','per','con'].indexOf(options.statKey)>=0?options.statKey:(weapon.stat||'str');
          var statBonus=combatStat(attacker,statKey),masteryBonus=Math.max(0,Math.min(3,Number(options.masteryBonus)||0)),learningAttackPenalty=combatLearningAttackPenalty(attacker);
          var attackerModifiers=combatStatusModifiers(attacker),targetModifiers=combatStatusModifiers(target),attackStatus=combatAttackStatusContext(room,attacker,target,distance);
          if(attackStatus.blocked)throw roomError(attackStatus.reasons[0],'combat-status-blocked');
          var forcedDisadvantage=attackerModifiers.hasDisadvantage||attackStatus.hasDisadvantage||combatStatusLevel(attacker,'exhausted')>=3;
          var mode=combatRollMode(String(options.mode||'normal'),attackStatus.hasAdvantage,forcedDisadvantage);
          var first=rollDie(20),second=mode==='normal'?null:rollDie(20),attackKeptIndex=second==null?0:(mode==='advantage'?(first>=second?0:1):(first<=second?0:1)),natural=(second==null?[first]:[first,second])[attackKeptIndex];
          var attackTotal=natural+statBonus+masteryBonus+attackerModifiers.attackMod+(Number(attackerOverride.attackMod)||0)+learningAttackPenalty,targetAc=Math.max(0,(Number(target.ac)||10)+targetModifiers.acMod+(Number(targetOverride.acMod)||0)),critical=natural===20,failed=natural===1,hit=!failed&&(critical||attackTotal>=targetAc),consumedLearningAttackEffects=combatConsumeLearningAttackPenalty(attacker);
          var consumedAttackStatuses=(Array.isArray(attacker.statusEffects)?attacker.statusEffects:[]).filter(function(effect){return effect&&effect.consumeOnAttack===true;}).map(function(effect){return normalizeCombatStatusKey(effect);}).filter(Boolean);if(consumedAttackStatuses.length){attacker.statusEffects=(Array.isArray(attacker.statusEffects)?attacker.statusEffects:[]).filter(function(effect){return !effect||effect.consumeOnAttack!==true;});var remainingAttackStatusKeys=attacker.statusEffects.map(normalizeCombatStatusKey);attacker.statuses=combatStatusKeys(attacker).filter(function(key){return consumedAttackStatuses.indexOf(key)<0||remainingAttackStatusKeys.indexOf(key)>=0;});}
          if(!preparedAttack){economy.long=0;if(restrictions.slowed)economy.short=0;}attacker.economy=economy;order[attackerIndex]=attacker;
          var stamp=operationStamp,updates={},statLabels={str:'Сила',dex:'Ловкость',int:'Интеллект',cha:'Харизма',per:'Восприятие',con:'Выносливость'};
          var attackerRequestUid=String(attacker.uid||attacker.summonedByUid||''),playerControlledSummon=!!(!attacker.uid&&attackerRequestUid&&room.members&&room.members[attackerRequestUid]&&room.members[attackerRequestUid].role==='player'),creatureRoll=!attacker.uid&&!playerControlledSummon,revealResult=!creatureRoll||!(room.scene&&room.scene.view&&room.scene.view.showCreatureRollTotals===false);
          updates['combat/order']=order;updates['combat/updatedAt']=stamp;updates['combat/appliedActionOperationIds']=combat.appliedActionOperationIds;if(preparedAttack)updates['combat/pendingPreparedAction']=null;if(consumedAttackStatuses.length&&attacker.uid){updates['members/'+attacker.uid+'/character/statuses']=attacker.statuses||[];updates['members/'+attacker.uid+'/character/statusEffects']=attacker.statusEffects||[];}if(consumedLearningAttackEffects.length&&attacker.uid){updates['members/'+attacker.uid+'/character/spellLearningEffects']=attacker.spellLearningEffects||[];updates['members/'+attacker.uid+'/character/revision']=firebase.increment(1);updates['members/'+attacker.uid+'/character/updatedAt']=stamp;updates['members/'+attacker.uid+'/character/updatedBy']=user.uid;updates['members/'+attacker.uid+'/character/source']='learning-attack-penalty-consumed';}
          var rollText=second==null?String(natural):(first+' / '+second+' → '+natural),resultText=failed?'автопромах':(critical?'КРИТ':(hit?'попадание':'промах'));
          var attackEventId='combat-hit-result-'+attackOperationId,damageOperationId=String(options.damageOperationId||('combat-damage-'+attackOperationId)).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
          updates['combat/lastActionOperation']=Object.assign({},combat.lastActionOperation,{resultEventId:attackEventId,targetKey:String(target.key||''),hit:hit});
          var attackRequest=attackerRequestUid&&room.members&&room.members[attackerRequestUid]&&room.members[attackerRequestUid].actionRequest;
          if(attackRequest&&attackRequest.actionKind==='combat-attack'&&attackRequest.status==='roll-requested'){
            updates['members/'+attackerRequestUid+'/actionRequest/stage']='hit-result';
            updates['members/'+attackerRequestUid+'/actionRequest/stageTimes/hit-result']=stamp;
            updates['members/'+attackerRequestUid+'/actionRequest/hitResultEventId']=attackEventId;
            updates['members/'+attackerRequestUid+'/actionRequest/hitResultAt']=stamp;
          }
          updates.combatEvent={id:attackEventId,operationId:attackOperationId,resultPhase:'hit',kind:critical?'combat-critical':'combat-attack',name:attacker.name||'Участник',portrait:attacker.portrait||'',text:(preparedAttack?'Исполняет подготовленную реакцию. ':'')+(confusion.triggered?'Замешательство меняет цель на «'+(target.name||confusion.targetName)+'». ':'')+'Атакует «'+(weapon.name||'оружием')+'» цель '+(target.name||'цель')+'. d20 '+rollText+' + '+statLabels[statKey]+' '+statBonus+(masteryBonus?' + мастерство '+masteryBonus:'')+(attackerModifiers.attackMod?' + состояния '+attackerModifiers.attackMod:'')+(learningAttackPenalty?' + последствие обучения '+learningAttackPenalty:'')+' = '+attackTotal+' против AC '+targetAc+' — '+resultText+(rangeOverride&&distance>rangeCells?' · мастер разрешил атаку вне дистанции':'')+(hit?'. Ожидание урона.':''),hiddenText:'Существо атакует цель '+(target.name||'цель')+'. Результат броска скрыт мастером.',creatureRoll:creatureRoll,revealResult:revealResult,preparedExecutionId:preparedAttack?preparedExecutionId:'',attackRoll:natural,attackRolls:second==null?[first]:[first,second],attackKeptIndex:attackKeptIndex,rollMode:mode,attackTotal:attackTotal,statusAttackMod:attackerModifiers.attackMod,learningAttackPenalty:learningAttackPenalty,consumedLearningEffects:consumedLearningAttackEffects.map(function(effect){return String(effect.id||'');}),consumedStatusEffects:consumedAttackStatuses,targetAc:targetAc,targetStatusAcMod:targetModifiers.acMod,hit:hit,critical:critical,confusionRedirected:!!confusion.triggered,damageFormula:String(weapon.damageFormula||'1d4'),damageStatBonus:statBonus,damageStatusBonus:attackerModifiers.damageMod,damageType:String(weapon.damageType||''),distanceCells:distance,rangeCells:rangeCells,actorKey:attacker.key,targetKey:target.key,attackerKey:attacker.key,rangeOverride:rangeOverride,weapon:weapon.name||'Оружие',ts:stamp,revealAt:stamp+3200};
          updates['combat/pendingDamage']=hit?{id:'pending-damage-'+attackOperationId,sourceEventId:attackEventId,hitResultAt:stamp,operationId:damageOperationId,damageOperationId:damageOperationId,attackerKey:String(attacker.key||''),attackerUid:attackerRequestUid,targetKey:String(target.key||''),weaponId:String(weapon.id||weaponId||''),statKey:statKey,masteryBonus:masteryBonus,mode:mode,bonusDiceCount:Math.max(0,Math.min(8,Math.floor(Number(options.bonusDiceCount)||0))),bonusDieSides:[4,6,8,10,12,20].indexOf(Number(options.bonusDieSides))>=0?Number(options.bonusDieSides):0,critical:critical,createdAt:stamp}:null;
          updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){
        if(error&&['room-required','master-only','room-not-found','combat-missing','combat-damage-required','combat-not-turn','combat-target-invalid','combat-target-down','combat-target-range','combat-zero-hp','combat-status-blocked','combat-action-spent','combat-weapon-disabled'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveCombatDamage: function (targetKey, options, participantKey) {
      options=options||{};targetKey=String(targetKey||'').slice(0,160);participantKey=String(participantKey||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();if(!session)throw roomError('Сначала войдите в комнату.','room-required');
        if(session.role!=='master')throw roomError('Урон применяет гейм-мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length)throw roomError('Сейчас нет активного боя.','combat-missing');
          var pendingDamage=combat.pendingDamage&&typeof combat.pendingDamage==='object'?combat.pendingDamage:null;
          var operationStamp=now(),damageOperationId=String(options.damageOperationId||options.operationId||pendingDamage&&pendingDamage.damageOperationId||pendingDamage&&pendingDamage.operationId||('combat-damage-'+operationStamp+'-'+Math.random().toString(36).slice(2,8))).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
          var damageOperation=beginCombatActionOperation(combat,damageOperationId,operationStamp,user.uid,'damage');
          if(damageOperation.duplicate){currentRoom=room;emit();return api.getSnapshot();}
          if(!pendingDamage)throw roomError('Нет подтверждённого попадания, ожидающего броска урона.','combat-damage-missing');
          combat=damageOperation.combat;order=Array.isArray(combat.order)?combat.order.slice():order;
          if(pendingDamage&&(String(pendingDamage.attackerKey||'')!==participantKey||String(pendingDamage.targetKey||'')!==targetKey))throw roomError('Сначала завершите ожидающий бросок урона.','combat-damage-required');
          var attackerIndex=participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):-1;
          if(attackerIndex<0)throw roomError('Участник не найден.','combat-participant-missing');
          var targetIndex=order.findIndex(function(entry){return entry&&entry.key===targetKey;});
          if(targetIndex<0||targetIndex===attackerIndex)throw roomError('Выберите другую цель.','combat-target-invalid');
          var attacker=combatEntryWithRoomStatuses(room,Object.assign({},order[attackerIndex])),target=combatEntryWithRoomStatuses(room,Object.assign({},order[targetIndex]));
          var profiles=combatWeaponProfiles(attacker),weaponId=String(pendingDamage.weaponId||options.weaponId||''),weapon=profiles.filter(function(item){return item&&String(item.id)===weaponId;})[0]||profiles[0];
          var damageDistance=combatEntryDistance(room,attacker,target),damageRangeCells=Math.max(0,combatRangeCells(weapon.range||'1 клетка')+(combatWeaponIsRanged(weapon)?combatLearningRangePenalty(attacker,combat):0));
          var statKey=['str','dex','int','cha','per','con'].indexOf(options.statKey)>=0?options.statKey:(weapon.stat||'str');
          var statBonus=combatDamageStatBonus(attacker,weapon,statKey);
          var attackerModifiers=combatStatusModifiers(attacker);
          var attackerOverride=attacker.gmCombatOverride&&typeof attacker.gmCombatOverride==='object'?attacker.gmCombatOverride:{};
          // The hit phase is the authoritative source for critical damage. The
          // request payload may arrive from another client before its nested
          // `details/critical` mirror is visible, so never lose the doubled dice.
          var critical=!!pendingDamage.critical;
          var damageResult=rollFormula(weapon.damageFormula||'1d4',critical);
          var bonusDieSides=[4,6,8,10,12,20].indexOf(Number(pendingDamage.bonusDieSides))>=0?Number(pendingDamage.bonusDieSides):0;
          var bonusDiceCount=bonusDieSides?Math.max(0,Math.min(8,Math.floor(Number(pendingDamage.bonusDiceCount)||0))):0;
          var bonusRolls=[],bonusRollCount=bonusDiceCount*(critical?2:1);
          for(var bonusIndex=0;bonusIndex<bonusRollCount;bonusIndex++)bonusRolls.push(Math.floor(Math.random()*bonusDieSides)+1);
          var bonusDamage=bonusRolls.reduce(function(sum,value){return sum+value;},0);
          var rawDamage=Math.max(0,damageResult.total+bonusDamage+statBonus+attackerModifiers.damageMod+(Number(attackerOverride.damageMod)||0)),damage=rawDamage,damageType=String(weapon.damageType||''),statusDamageTraits=combatStatusDamageTraits(target,damageType),resisted=combatHasDamageTrait(target.resistances,damageType)||statusDamageTraits.resisted,vulnerable=combatHasDamageTrait(target.vulnerabilities,damageType)||statusDamageTraits.vulnerable,immune=combatHasDamageTrait(target.immunities,damageType);
          if(immune)damage=0;else if(resisted&&!vulnerable)damage=Math.floor(damage/2);else if(vulnerable&&!resisted)damage*=2;
          var vitalsResult=applyVitalsDomainOperation(target,{damage:damage}),before=vitalsResult.beforeHp,absorbed=vitalsResult.absorbed,hpDamage=vitalsResult.hpDamage,after=vitalsResult.hp,tempAfter=vitalsResult.tempHp,reachedZero=vitalsResult.reachedZero;
          var stamp=operationStamp,attackerRequestUid=String(attacker.uid||attacker.summonedByUid||''),playerControlledSummon=!!(!attacker.uid&&attackerRequestUid&&room.members&&room.members[attackerRequestUid]&&room.members[attackerRequestUid].role==='player'),creatureRoll=!attacker.uid&&!playerControlledSummon,revealResult=!creatureRoll||!(room.scene&&room.scene.view&&room.scene.view.showCreatureRollTotals===false);
          target.hp=after;target.tempHp=tempAfter;var brokenDamageStatuses=damage>0?(Array.isArray(target.statusEffects)?target.statusEffects:[]).filter(function(effect){return effect&&effect.breakOnDamage===true;}).map(normalizeCombatStatusKey).filter(Boolean):[];if(brokenDamageStatuses.length){target.statusEffects=(Array.isArray(target.statusEffects)?target.statusEffects:[]).filter(function(effect){return !effect||effect.breakOnDamage!==true;});var remainingDamageStatusKeys=target.statusEffects.map(normalizeCombatStatusKey);target.statuses=combatStatusKeys(target).filter(function(key){return brokenDamageStatuses.indexOf(key)<0||remainingDamageStatusKeys.indexOf(key)>=0;});}syncCombatZeroHp(target,before,attacker.key,stamp);order[targetIndex]=target;
          var concentrationCheck=createConcentrationCheck(room,target,hpDamage,stamp),concentrationTouched=[];if(concentrationCheck&&!target.uid){var concentrationNatural=rollDie(20),concentrationBonusRolls=[],concentrationBonus=0;(concentrationCheck.bonusDice||[]).forEach(function(item){var bonusRoll=rollFormula(item.formula,false);concentrationBonus+=Number(bonusRoll.total)||0;concentrationBonusRolls=concentrationBonusRolls.concat(bonusRoll.rolls||[]);});var concentrationModifier=combatStat(target,'con'),concentrationTotal=concentrationNatural+concentrationModifier+concentrationBonus,concentrationSuccess=concentrationNatural===20||(concentrationNatural!==1&&concentrationTotal>=concentrationCheck.dc);concentrationCheck=Object.assign({},concentrationCheck,{status:'resolved',roll:concentrationNatural,modifier:concentrationModifier,itemBonus:concentrationBonus,itemBonusRolls:concentrationBonusRolls,total:concentrationTotal,success:concentrationSuccess,resolvedAt:stamp,rolledBy:'master'});if(!concentrationSuccess){var concentrationBreak=breakConcentrationSource(room,order,concentrationCheck.sourceId);order=concentrationBreak.order;concentrationTouched=concentrationBreak.touched;syncConcentrationBreakRoom(room,order,concentrationTouched);target=order[targetIndex];}}
          var updates={};
          updates['combat/order']=order;updates['combat/pendingDamage']=null;updates['combat/updatedAt']=stamp;updates['combat/appliedActionOperationIds']=combat.appliedActionOperationIds;
          if(concentrationCheck&&target.uid)updates['members/'+target.uid+'/concentrationCheck']=concentrationCheck;
          concentrationTouched.forEach(function(index){queueCombatEntryState(room,updates,order[index],false);});
          if(target.uid){
            updates['members/'+target.uid+'/character/hpCur']=after;
            updates['members/'+target.uid+'/character/tempHp']=tempAfter;
            updates['members/'+target.uid+'/character/deathSaves']=target.zeroHp||null;
            updates['members/'+target.uid+'/character/revision']=firebase.increment(1);
            updates['members/'+target.uid+'/character/updatedAt']=stamp;
            updates['members/'+target.uid+'/character/updatedBy']=user.uid;
            updates['members/'+target.uid+'/character/source']='combat-damage';
            updates['members/'+target.uid+'/character/syncOperationId']=damageOperationId;
            if(brokenDamageStatuses.length){updates['members/'+target.uid+'/character/statuses']=target.statuses||[];updates['members/'+target.uid+'/character/statusEffects']=target.statusEffects||[];}
          }
          if(target.tokenId){
            (room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,index){if(token&&String(token.id)===String(target.tokenId)){updates['scene/tokens/'+index+'/hp']=after;updates['scene/tokens/'+index+'/tempHp']=tempAfter;if(brokenDamageStatuses.length){updates['scene/tokens/'+index+'/statuses']=target.statuses||[];updates['scene/tokens/'+index+'/statusEffects']=target.statusEffects||[];}}});
            Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,index){if(token&&String(token.id)===String(target.tokenId)){updates['zones/'+zoneId+'/tokens/'+index+'/hp']=after;updates['zones/'+zoneId+'/tokens/'+index+'/tempHp']=tempAfter;if(brokenDamageStatuses.length){updates['zones/'+zoneId+'/tokens/'+index+'/statuses']=target.statuses||[];updates['zones/'+zoneId+'/tokens/'+index+'/statusEffects']=target.statusEffects||[];}}});});
          }
          var damageNote=immune?' · иммунитет':(resisted&&!vulnerable?' · сопротивление':(vulnerable&&!resisted?' · уязвимость':(resisted&&vulnerable?' · сопротивление и уязвимость нейтрализованы':'')));
          var damageEventId='combat-damage-result-'+damageOperationId;
          var zeroHpText=reachedZero?(target.uid?' Цель достигает 0 HP — на её ходу потребуется ручной бросок борьбы за жизнь.':' Цель достигает 0 HP — мастер решает, оставить существо сражённым или подтвердить его смерть.') : '';
          var zeroHpTextUk=reachedZero?(target.uid?' Ціль досягає 0 HP — у свій хід вона має вручну виконати кидок боротьби за життя.':' Ціль досягає 0 HP — Майстер вирішує, залишити істоту переможеною чи підтвердити її смерть.') : '';
          var retaliationRequest=createRetaliationSpikeRequest(room,combat,attacker,target,damage,damageEventId,stamp);
          if(retaliationRequest)updates['members/'+target.uid+'/reactionRequest']=retaliationRequest;
          updates['combat/lastActionOperation']=Object.assign({},combat.lastActionOperation,{resultEventId:damageEventId,targetKey:String(target.key||''),damage:damage});
          var damageRequest=attackerRequestUid&&room.members&&room.members[attackerRequestUid]&&room.members[attackerRequestUid].actionRequest;
          if(damageRequest&&damageRequest.actionKind==='combat-attack'&&damageRequest.status==='damage-roll-requested'){
            updates['members/'+attackerRequestUid+'/actionRequest/stage']='applied';
            updates['members/'+attackerRequestUid+'/actionRequest/stageTimes/damage-result']=stamp;
            updates['members/'+attackerRequestUid+'/actionRequest/stageTimes/applied']=stamp;
            updates['members/'+attackerRequestUid+'/actionRequest/damageResultEventId']=damageEventId;
            updates['members/'+attackerRequestUid+'/actionRequest/damageResultAt']=stamp;
            updates['members/'+attackerRequestUid+'/actionRequest/appliedAt']=stamp;
          }
          updates.combatEvent={id:damageEventId,operationId:damageOperationId,resultPhase:'damage',sourceEventId:String(pendingDamage.sourceEventId||''),kind:'combat-damage',name:attacker.name||'Участник',portrait:attacker.portrait||'',text:'Наносит урон оружием «'+(weapon.name||'оружие')+'» цели '+(target.name||'цель')+'. Урон '+damage+' ('+damageResult.formula+(critical?' ×2 кубы':'')+(bonusDiceCount?' + '+bonusDiceCount+'d'+bonusDieSides+(critical?' ×2':''):'')+(attackerModifiers.damageMod?' · состояния '+attackerModifiers.damageMod:'')+damageNote+').'+(absorbed?' Временные HP поглощают '+absorbed+(hpDamage?' — в здоровье проходит '+hpDamage+'.':'.'):'')+(brokenDamageStatuses.length?' Гипнотический транс рассеян.':'')+(concentrationCheck?(concentrationCheck.status==='resolved'?(concentrationCheck.success?' Концентрация сохранена.':' Концентрация потеряна.'):' Нужен спасбросок концентрации DC '+concentrationCheck.dc+'.'):'')+(retaliationRequest?' Доступен «Ответный Шип»: игрок выбирает, тратить ли реакцию.':'')+zeroHpText,textUk:'Завдає шкоди зброєю «'+(weapon.name||'зброя')+'» цілі '+(target.nameUk||target.name||'ціль')+'. Шкода '+damage+'.'+(retaliationRequest?' Доступний «Шип відплати»: гравець обирає, чи витрачати реакцію.':'')+zeroHpTextUk,hiddenText:'Существо наносит урон цели '+(target.name||'цель')+'. Значение броска скрыто мастером.',hiddenTextUk:'Істота завдає шкоди цілі '+(target.nameUk||target.name||'ціль')+'. Значення кидка приховано Майстром.',creatureRoll:creatureRoll,revealResult:revealResult,beforeHp:before,beforeTempHp:vitalsResult.beforeTempHp,damage:damage,damageRolls:(damageResult.rolls||[]).concat(bonusRolls),baseDamageRollCount:(damageResult.rolls||[]).length,bonusDieSides:bonusDieSides,bonusDiceCount:bonusDiceCount,damageFormula:damageResult.formula||String(weapon.damageFormula||'1d4'),damageStatBonus:statBonus,damageStatusBonus:attackerModifiers.damageMod,hpDamage:hpDamage,tempHpAbsorbed:absorbed,tempHpRemaining:tempAfter,rawDamage:rawDamage,damageType:damageType,critical:critical,brokenStatusEffects:brokenDamageStatuses,concentrationCheck:concentrationCheck,retaliationRequestId:retaliationRequest&&retaliationRequest.id||'',actorKey:attacker.key,targetKey:target.key,attackerKey:attacker.key,distanceCells:damageDistance,rangeCells:damageRangeCells,weapon:weapon.name||'Оружие',zeroHp:reachedZero,ts:stamp,revealAt:stamp+3200};
          updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){
        if(error&&['room-required','master-only','room-not-found','combat-missing','combat-damage-missing','combat-damage-required','combat-participant-missing','combat-target-invalid'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    finishApprovedDamageRoll: function (requestUid, requestId, accepted, eventId, errorText) {
      requestUid=String(requestUid||'').slice(0,128);requestId=String(requestId||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Завершить бросок может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var request=room.members&&room.members[requestUid]&&room.members[requestUid].actionRequest;
          if(!request||request.id!==requestId){currentRoom=room;emit();return api.getSnapshot();}
          if(request.status!=='damage-roll-requested'){currentRoom=room;emit();return api.getSnapshot();}
          var damageResolvedAt=accepted?now():null,damageEventId=accepted?String(eventId||''):null;
          var update={status:accepted?'resolved':'damage-requested',stage:accepted?'resolved':'damage-ready',resolvedAt:damageResolvedAt,resultEventId:damageEventId,damageResultEventId:damageEventId,damageResultAt:damageResolvedAt,rollError:accepted?null:String(errorText||'Не удалось нанести урон').slice(0,180)};
          update['stageTimes/'+update.stage]=accepted?damageResolvedAt:now();
          return firebase.update(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),update).then(function(){return refreshRoom(session.code);}).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    requestCombatSavingThrow: function (targetKey, options) {
      targetKey = String(targetKey || '').slice(0, 160);
      options = options || {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Спасбросок назначает гейм-мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var combat=room.combat,order=combat&&combat.active&&Array.isArray(combat.order)?combat.order:[];
          var target=order.find(function(entry){return entry&&String(entry.key||'')===targetKey;})||null;
          var memberUid=String(target&&target.uid||'');
          if(!memberUid&&targetKey.indexOf('member:')===0)memberUid=targetKey.slice(7);
          if(!memberUid&&room.members&&room.members[targetKey])memberUid=targetKey;
          var member=memberUid&&room.members&&room.members[memberUid],character=member&&member.character;
          if(!member||!character)throw roomError('Назначить спасбросок можно только герою игрока.', 'player-required');
          var statKey=['str','dex','int','cha','per','con'].indexOf(options.statKey)>=0?options.statKey:'con';
          var labels={str:'Сила',dex:'Ловкость',int:'Интеллект',cha:'Харизма',per:'Восприятие',con:'Выносливость'};
          var dc=Math.max(1,Math.min(40,Number(options.dc)||10)),bonus=Math.max(-10,Math.min(10,Number(options.bonus)||0));
          var mode=['advantage','disadvantage'].indexOf(options.mode)>=0?options.mode:'normal';
          var removeStatus=String(options.removeStatus||'').slice(0,80),stamp=now();
          var request={
            id:'combat-save-request-'+stamp+'-'+Math.random(),uid:memberUid,
            name:target&&target.name||character.name||member.name||'Герой',portrait:target&&target.portrait||character.portrait||'',
            actionKind:'saving-throw',status:'roll-requested',stage:'waiting-roll',
            text:'Спасбросок: '+labels[statKey]+' · DC '+dc,createdAt:stamp,rollRequestedAt:stamp,
            resolution:{mode:'saving-throw',rollMode:mode,statKey:statKey,actorStat:statKey,dc:dc,bonus:bonus,removeStatus:removeStatus,targetKey:target&&target.key||'member:'+memberUid,configuredAt:stamp,configuredBy:user.uid}
          };
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+memberUid+'/actionRequest'),function(current){
            if(current&&['pending','approved','roll-requested','damage-requested','damage-roll-requested'].indexOf(String(current.status||''))>=0)return;
            return request;
          }).then(function(transaction){
            if(!transaction||!transaction.committed)throw roomError('У игрока уже есть незавершённая заявка.', 'request-busy');
            return firebase.update(roomRef(session.code),{updatedAt:stamp}).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
          });
        });
      }).catch(function(error){
        if(error&&['master-only','room-not-found','player-required','request-busy'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    rollCombatSavingThrow: function (requestId, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,180);simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);
      return ensureReady().then(function(user){
        var session=readSession();
        if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Назначенный спасбросок бросает игрок.','player-only');
        var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;
        if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(session.role==='master'&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,resolution=request&&request.resolution;
          if(!request||request.id!==requestId||request.actionKind!=='saving-throw'||request.status!=='roll-requested'||!resolution)throw roomError('Этот спасбросок уже выполнен или отменён.','request-missing');
          var combat=room.combat,activeCombat=!!(combat&&combat.active),order=activeCombat&&Array.isArray(combat.order)?combat.order.slice():[];
          var targetIndex=order.findIndex(function(entry){return entry&&String(entry.key||'')===String(resolution.targetKey||'');}),target=null;
          if(targetIndex>=0)target=combatEntryWithRoomStatuses(room,Object.assign({},order[targetIndex]));
          if(!target){var character=member.character||{};target={key:'member:'+requestUid,uid:requestUid,kind:'hero',name:character.name||member.name||'Герой',portrait:character.portrait||'',hp:Math.max(0,combatNumber(character.hpCur,0)),hpMax:Math.max(0,combatNumber(character.hpMax,0)),tempHp:Math.max(0,combatNumber(character.tempHp,0)),ac:Math.max(0,combatNumber(character.ac,10)),stats:character.stats||{},statuses:Array.isArray(character.statuses)?character.statuses:[],statusEffects:Array.isArray(character.statusEffects)?character.statusEffects:[]};}
          var statKey=['str','dex','int','cha','per','con'].indexOf(resolution.statKey)>=0?resolution.statKey:'con';
          var labels={str:'Сила',dex:'Ловкость',int:'Интеллект',cha:'Харизма',per:'Восприятие',con:'Выносливость'};
          var dc=Math.max(1,Math.min(40,Number(resolution.dc)||10)),bonus=Math.max(-10,Math.min(10,Number(resolution.bonus)||0));
          var modifier=combatStat(target,statKey)+bonus,mode=['advantage','disadvantage'].indexOf(resolution.rollMode)>=0?resolution.rollMode:'normal';
          var statusModifiers=combatStatusModifiers(target),keys=combatStatusKeys(target),exhaustionLevel=combatStatusLevel(target,'exhausted');
          mode=combatRollMode(mode,false,statusModifiers.hasDisadvantage||statusModifiers.saveDisadvantage||(statKey==='dex'&&(statusModifiers.dexSaveDisadvantage||keys.indexOf('restrain')>=0))||exhaustionLevel>=3);
          var first=rollDie(20),second=mode==='normal'?null:rollDie(20),natural=second==null?first:(mode==='advantage'?Math.max(first,second):Math.min(first,second));
          var total=natural+modifier,success=natural===20||(natural!==1&&total>=dc),removeKey=String(resolution.removeStatus||'').slice(0,80),stamp=now();
          if(success&&removeKey){target.statuses=(target.statuses||[]).filter(function(status){return String(typeof status==='string'?status:status&&(status.key||status.statusKey||status.id)||'')!==removeKey;});target.statusEffects=(target.statusEffects||[]).filter(function(effect){return String(effect&&(effect.statusKey||effect.key||effect.id)||'')!==removeKey;});}
          if(targetIndex>=0)order[targetIndex]=target;
          var rolls=second==null?[first]:[first,second],rollItems=rolls.map(function(value){return{sides:20,value:value,total:value+modifier,statLabel:'Спасбросок',outcome:value===20?'critical-success':value===1?'critical-fail':'',kept:value===natural,rollMode:mode};});
          var result={mode:'saving-throw',rollMode:mode,saveRoll:natural,saveRolls:rolls,modifier:modifier,total:total,dc:dc,success:success,rolls:rollItems,rolledAt:stamp};
          var nextRequest=Object.assign({},request,{status:'resolved',stage:'resolved',result:result,resultAt:stamp,resolvedAt:stamp});
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){
            if(!current||current.id!==request.id||current.actionKind!=='saving-throw'||current.status!=='roll-requested')return;
            return nextRequest;
          }).then(function(transaction){
            if(!transaction||!transaction.committed)throw roomError('Этот спасбросок уже выполнен или отменён.','request-missing');
            var updates={};if(activeCombat){updates['combat/order']=order;updates['combat/updatedAt']=stamp;}if(success&&removeKey)queueCombatEntryState(room,updates,target,false);
            var rollText=second==null?String(natural):first+' / '+second+' → '+natural;
            updates.combatEvent={id:'combat-save-'+stamp+'-'+Math.random(),kind:success?'combat-save-success':'combat-save-fail',name:target.name||'Участник',portrait:target.portrait||'',text:'Спасбросок: '+labels[statKey]+'. d20 '+rollText+(modifier?' '+(modifier>0?'+ ':'- ')+Math.abs(modifier):'')+' = '+total+' против DC '+dc+' — '+(success?'успех':'провал')+(success&&removeKey?'. Состояние снято.':'.'),saveRoll:natural,saveRolls:rolls,rollMode:mode,statKey:statKey,modifier:modifier,total:total,dc:dc,success:success,targetKey:target.key,removedStatus:success?removeKey:'',ts:stamp,revealAt:stamp+3200};updates.updatedAt=stamp;
            return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
          });
        });
      }).catch(function(error){
        if(error&&['player-only','master-only','room-not-found','request-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resolveCombatSavingThrow: function (targetKey, options) {
      targetKey = String(targetKey || '').slice(0, 160);
      options = options || {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Спасбросок назначает гейм-мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var combat = room.combat, activeCombat=!!(combat&&combat.active),order = activeCombat && Array.isArray(combat.order) ? combat.order.slice() : [];
          var targetIndex = order.findIndex(function (entry) { return entry && entry.key === targetKey; }),target=null;
          if(targetIndex>=0)target=combatEntryWithRoomStatuses(room,Object.assign({},order[targetIndex]));
          if(!target){var memberUid=targetKey.indexOf('member:')===0?targetKey.slice(7):'',member=memberUid&&room.members&&room.members[memberUid],character=member&&member.character;if(character)target={key:'member:'+memberUid,uid:memberUid,kind:'hero',name:character.name||member.name||'Герой',portrait:character.portrait||'',hp:Math.max(0,combatNumber(character.hpCur,0)),hpMax:Math.max(0,combatNumber(character.hpMax,0)),tempHp:Math.max(0,combatNumber(character.tempHp,0)),ac:Math.max(0,combatNumber(character.ac,10)),stats:character.stats||{},statuses:Array.isArray(character.statuses)?character.statuses:[],statusEffects:Array.isArray(character.statusEffects)?character.statusEffects:[]};}
          if (!target) throw roomError('Участник не найден.', 'combat-participant-missing');
          var statKey = ['str','dex','int','cha','per','con'].indexOf(options.statKey) >= 0 ? options.statKey : 'con';
          var statLabels = {str:'Сила',dex:'Ловкость',int:'Интеллект',cha:'Харизма',per:'Восприятие',con:'Выносливость'};
          var dc = Math.max(1, Math.min(40, Number(options.dc) || 10));
          var bonus = Math.max(-10, Math.min(10, Number(options.bonus) || 0));
          var modifier = combatStat(target, statKey) + bonus;
          var mode = ['advantage','disadvantage'].indexOf(options.mode) >= 0 ? options.mode : 'normal';
          var statusModifiers = combatStatusModifiers(target);
          var keys = combatStatusKeys(target);
          var exhaustionLevel = combatStatusLevel(target,'exhausted');
          mode = combatRollMode(mode, false, statusModifiers.hasDisadvantage || statusModifiers.saveDisadvantage || (statKey === 'dex' && (statusModifiers.dexSaveDisadvantage || keys.indexOf('restrain') >= 0)) || exhaustionLevel >= 3);
          var first = rollDie(20), second = mode === 'normal' ? null : rollDie(20);
          var natural = second == null ? first : (mode === 'advantage' ? Math.max(first, second) : Math.min(first, second));
          var total = natural + modifier;
          var success = natural === 20 || (natural !== 1 && total >= dc);
          var removeKey = String(options.removeStatus || '').slice(0, 80);
          if (success && removeKey) {
            target.statuses = (target.statuses || []).filter(function (status) { return String(typeof status === 'string' ? status : status && (status.key || status.statusKey || status.id) || '') !== removeKey; });
            target.statusEffects = (target.statusEffects || []).filter(function (effect) { return String(effect && (effect.statusKey || effect.key || effect.id) || '') !== removeKey; });
          }
          if(targetIndex>=0)order[targetIndex] = target;
          var stamp = now(), updates = {};
          if(activeCombat){updates['combat/order'] = order;updates['combat/updatedAt'] = stamp;}
          if (success && removeKey) queueCombatEntryState(room, updates, target, false);
          var rolls = second == null ? [first] : [first, second];
          var rollText = second == null ? String(natural) : first+' / '+second+' → '+natural;
          updates.combatEvent = {
            id:'combat-save-'+stamp+'-'+Math.random(), kind:success?'combat-save-success':'combat-save-fail',
            name:target.name || 'Участник', portrait:target.portrait || '',
            text:'Спасбросок: '+statLabels[statKey]+'. d20 '+rollText+(modifier?' '+(modifier>0?'+ ':'- ')+Math.abs(modifier):'')+' = '+total+' против DC '+dc+' — '+(success?'успех':'провал')+(success&&removeKey?'. Состояние снято.':'.'),
            saveRoll:natural, saveRolls:rolls, rollMode:mode, statKey:statKey,
            modifier:modifier, total:total, dc:dc, success:success,
            targetKey:target.key, removedStatus:success?removeKey:'', ts:stamp, revealAt:stamp+3200
          };
          updates.updatedAt = stamp;
          return firebase.update(roomRef(session.code), updates).then(function () { return refreshRoom(session.code).then(function () { return api.getSnapshot(); }); });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found','combat-missing','combat-participant-missing'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    prepareCombatAbilityWorkflow: function (requestUid, targetKeys, options) {
      requestUid=String(requestUid||'').slice(0,128);targetKeys=(Array.isArray(targetKeys)?targetKeys:[targetKeys]).map(function(key){return String(key||'').slice(0,160);}).filter(Boolean).filter(function(key,index,list){return list.indexOf(key)===index;}).slice(0,30);options=options&&typeof options==='object'?options:{};
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Поэтапный розыгрыш запускает мастер.','master-only',null,'Поетапний розіграш запускає майстер.');
        var abortCode='',abortMessage='',stamp=now();
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,ability=request&&request.ability,automation=spellAutomationApi();
          if(!request||request.actionKind!=='ability'||request.status!=='pending'||!ability||!automation||!spellResolutionPlanFor(ability)){abortCode='request-missing';return;}
          var targets=combatWorkflowTargets(room,targetKeys);if(!targets.length){abortCode='combat-participant-missing';return;}
          var workflowCombat=room.combat,workflowOrder=workflowCombat&&Array.isArray(workflowCombat.order)?workflowCombat.order:[],workflowActorIndex=workflowOrder.findIndex(function(entry){return entry&&String(entry.uid||'')===String(requestUid);}),workflowActor=workflowActorIndex>=0?combatEntryWithRoomStatuses(room,workflowOrder[workflowActorIndex]):null,workflowTargets=targetKeys.map(function(key){var entry=workflowOrder.find(function(candidate){return candidate&&String(candidate.key||'')===String(key);});return entry?combatEntryWithRoomStatuses(room,entry):null;}).filter(Boolean);
          if(workflowCombat&&workflowCombat.active&&workflowActor){abortMessage=combatAbilityZoneBlock(room,workflowCombat,workflowActor,ability)||combatAbilityStatusBlock(workflowActor,ability,workflowTargets);if(abortMessage){abortCode='combat-status-blocked';return;}}
          if(String(ability.automationKey||'')==='sweeping-strike-v1'){
            var sweepingOrder=room.combat&&Array.isArray(room.combat.order)?room.combat.order:[],sweepingActor=sweepingOrder.find(function(entry){return entry&&String(entry.uid||'')===String(requestUid);}),sweepingTargets=targetKeys.map(function(key){return sweepingOrder.find(function(entry){return entry&&String(entry.key||'')===String(key);});}),sweepingWeapon=sweepingActor&&combatWeaponProfiles(sweepingActor).find(function(profile){return profile&&String(profile.id||'')===String(ability.weaponId||'')&&Number(profile.handsRequired)===2&&combatRangeCells(profile.range||'1 клетка')<=1;});
            if(!sweepingActor||targetKeys.length!==2||sweepingTargets.some(function(target){return !target;})){abortCode='sweeping-target-count';return;}
            if(!sweepingWeapon){abortCode='combat-weapon-invalid';return;}
            var sweepingDistances=sweepingTargets.map(function(target){return combatEntryDistance(room,sweepingActor,target);}),sweepingAdjacency=combatEntryDistance(room,sweepingTargets[0],sweepingTargets[1]);
            if(sweepingTargets.some(function(target,index){return combatEntriesAreAllies(sweepingActor,target)||Number(target.hp==null?target.hpMax:target.hp)<=0||sweepingDistances[index]==null||sweepingDistances[index]>1;})){abortCode='sweeping-target-invalid';return;}
            if(sweepingAdjacency==null||sweepingAdjacency>1){abortCode='sweeping-target-adjacency';return;}
          }
          if(String(ability.automationKey||'')==='storm-arrow-v1'){
            var stormOrder=room.combat&&Array.isArray(room.combat.order)?room.combat.order:[],stormActorIndex=stormOrder.findIndex(function(entry){return entry&&String(entry.uid||'')===String(requestUid);}),stormActor=stormActorIndex>=0?stormOrder[stormActorIndex]:null,stormTargets=targetKeys.map(function(key){return stormOrder.find(function(entry){return entry&&String(entry.key||'')===String(key);});}),stormWeapon=stormActor&&combatWeaponProfiles(stormActor).find(function(profile){return profile&&String(profile.id||'')===String(ability.weaponId||'')&&combatWeaponIsRanged(profile);});
            if(!stormActor||targetKeys.length!==2||stormTargets.some(function(target){return !target;})){abortCode='storm-target-count';return;}
            if(!stormWeapon){abortCode='storm-weapon-invalid';return;}
            var stormEconomy=Object.assign({long:1,short:1,reaction:1,movement:0,movementMax:0},stormActor.economy||{}),stormMovementMax=stormActor.economy&&stormActor.economy.movementMax!=null?Math.max(0,Number(stormEconomy.movementMax)||0):Math.max(0,Number(stormEconomy.movement)||0),stormTurnIndex=Math.max(0,Math.min(stormOrder.length-1,Number(room.combat&&room.combat.turnIndex)||0));
            if(stormActorIndex!==stormTurnIndex||Number(stormEconomy.long||0)<1||Number(stormEconomy.short||0)<1||Number(stormEconomy.movement||0)<stormMovementMax){abortCode='storm-turn-unavailable';return;}
            var stormRange=Math.max(0,combatRangeCells(stormWeapon.range||stormWeapon.rangeCells||ability.rangeCells||'1 клетка')+combatLearningRangePenalty(stormActor,room.combat)),stormDistances=stormTargets.map(function(target){return combatEntryDistance(room,stormActor,target);}),stormAdjacency=combatEntryDistance(room,stormTargets[0],stormTargets[1]);
            if(stormTargets.some(function(target,index){return combatEntriesAreAllies(stormActor,target)||Number(target.hp==null?target.hpMax:target.hp)<=0||stormDistances[index]==null||stormDistances[index]>stormRange;})){abortCode='storm-target-invalid';return;}
            if(stormAdjacency==null||stormAdjacency>1){abortCode='storm-target-adjacency';return;}
            ability.rangeCells=stormRange;
          }
          var ledger=typeof automation.spellModifierLedger==='function'?automation.spellModifierLedger(ability,equippedSpellModifierSources(member.character),{usage:member.character&&member.character.abilityUsage,battleScopeKey:combatBattleScopeKey(room.combat)}):{version:1,entries:[]};
          var selectedIds=(Array.isArray(options.itemModifierIds)?options.itemModifierIds:[]).map(String).slice(0,20),selectedTargets=options.itemModifierTargets&&typeof options.itemModifierTargets==='object'?options.itemModifierTargets:{},selectedUnavailable=(ledger.entries||[]).some(function(entry){return selectedIds.indexOf(String(entry.id))>=0&&entry.available===false;}),selectedTargetMissing=(ledger.entries||[]).some(function(entry){return selectedIds.indexOf(String(entry.id))>=0&&entry.targetLimit&&!selectedTargets[entry.id];}),workflow;if(selectedUnavailable){abortCode='item-effect-exhausted';return;}if(selectedTargetMissing){abortCode='item-effect-target-required';return;}workflow=automation.createResolutionWorkflow(ability,{casterUid:requestUid,targets:targets,flags:{collision:options.collision===true,variantRoll:options.variantRoll!==false},itemLedger:(ledger.entries||[]).map(function(entry){entry=Object.assign({},entry);entry.selected=entry.available!==false&&(entry.optional===false||selectedIds.indexOf(String(entry.id))>=0);entry.targetKey=String(selectedTargets[entry.id]||'').slice(0,160);return entry;})});
          if(!workflow){abortCode='workflow-invalid';return;}
          var formulaOverrides=options.formulaOverrides&&typeof options.formulaOverrides==='object'?options.formulaOverrides:{};
          workflow.assignments.forEach(function(assignment){var formula=String(formulaOverrides[assignment.stepKey]||'').replace(/\s+/g,'');if(assignment.gmEditable&&/^\d{1,2}d(?:4|6|8|10|12|20|100)(?:[+-]\d{1,3})?$/.test(formula))assignment.formula=formula;});
          workflow=automation.advanceResolutionWorkflow(workflow);workflow.createdAt=stamp;workflow.updatedAt=stamp;
          request.abilityResolution={version:3,targetKeys:targetKeys.slice(),workflow:workflow,workflowOptions:{formulaOverrides:formulaOverrides,itemModifierIds:selectedIds,itemModifierTargets:selectedTargets}};
          var activation=activateCombatAbilityWorkflow(room,requestUid,request,stamp,user.uid);if(!activation.ok){abortCode=activation.code;return;}
          member.actionRequest=activation.request;room.updatedAt=stamp;if(room.combat)room.combat.updatedAt=stamp;return room;
        }).then(function(result){
          if(!result||!result.committed){
            if(abortCode==='request-busy')throw roomError('У выбранного игрока уже есть незавершённая заявка.','request-busy',null,'У вибраного гравця вже є незавершена заявка.');
            if(abortCode==='player-required')throw roomError('Для броска цели нужен подключённый игрок.','player-required',null,'Для кидка цілі потрібен підключений гравець.');
            if(abortCode==='combat-participant-missing')throw roomError('Выберите хотя бы одну цель на сцене.','combat-participant-missing',null,'Виберіть хоча б одну ціль на сцені.');
            if(abortCode==='combat-status-blocked')throw roomError(abortMessage||'Текущее состояние запрещает начать розыгрыш заклинания.','combat-status-blocked',null,'Поточний стан забороняє почати розіграш закляття.');
            if(abortCode==='sweeping-target-count')throw roomError('Для «Размашистого удара» нужны ровно две разные цели.','combat-target-invalid',null,'Для «Розмашистого удару» потрібні рівно дві різні цілі.');
            if(abortCode==='sweeping-target-invalid')throw roomError('Обе цели «Размашистого удара» должны быть живыми врагами в соседних с героем клетках.','combat-target-invalid',null,'Обидві цілі «Розмашистого удару» мають бути живими ворогами в сусідніх із героєм клітинках.');
            if(abortCode==='sweeping-target-adjacency')throw roomError('Цели «Размашистого удара» должны стоять рядом друг с другом. Применение не потрачено.','combat-target-invalid',null,'Цілі «Розмашистого удару» мають стояти поруч одна з одною. Використання не витрачено.');
            if(abortCode==='storm-target-count')throw roomError('Для «Стрелы-бури» нужны ровно две разные цели.','combat-target-invalid',null,'Для «Стріли-бурі» потрібні рівно дві різні цілі.');
            if(abortCode==='storm-target-invalid')throw roomError('Обе цели «Стрелы-бури» должны быть живыми врагами в дальности выбранного оружия. Применение не потрачено.','combat-target-invalid',null,'Обидві цілі «Стріли-бурі» мають бути живими ворогами в дальності обраної зброї. Використання не витрачено.');
            if(abortCode==='storm-target-adjacency')throw roomError('Цели «Стрелы-бури» должны стоять рядом друг с другом. Применение не потрачено.','combat-target-invalid',null,'Цілі «Стріли-бурі» мають стояти поруч одна з одною. Використання не витрачено.');
            if(abortCode==='storm-turn-unavailable')throw roomError('«Стрела-буря» требует нетронутого хода: до выстрела нельзя двигаться или тратить другое действие.','combat-action-spent',null,'«Стріла-буря» потребує недоторканого ходу: до пострілу не можна рухатися чи витрачати іншу дію.');
            if(abortCode==='storm-weapon-invalid')throw roomError('Для «Стрелы-бури» нужно экипированное дальнобойное оружие.','combat-weapon-invalid',null,'Для «Стріли-бурі» потрібна споряджена далекобійна зброя.');
            if(abortCode==='combat-weapon-invalid')throw roomError('Для «Размашистого удара» нужно экипированное двуручное оружие ближнего боя.','combat-weapon-invalid',null,'Для «Розмашистого удару» потрібна споряджена дворучна зброя ближнього бою.');
            if(abortCode==='item-effect-exhausted')throw roomError('Выбранный эффект предмета уже использован в этом бою.','item-effect-exhausted',null,'Обраний ефект предмета вже використано в цьому бою.');
            if(abortCode==='item-effect-target-required')throw roomError('Для предметного эффекта выберите одну цель.','item-effect-target-required',null,'Для ефекту предмета оберіть одну ціль.');
            if(abortCode==='master-only')throw roomError('Эта комната принадлежит другому мастеру.','master-only');
            if(abortCode==='room-not-found')throw roomError('Комната больше недоступна.','room-not-found');
            throw roomError('Заявка заклинания уже изменилась.','request-missing',null,'Заявка закляття вже змінилася.');
          }
          currentRoom=result.snapshot.val();emit();return api.getSnapshot();
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','request-missing','request-busy','player-required','combat-participant-missing','combat-target-invalid','combat-weapon-invalid','combat-action-spent','combat-status-blocked','item-effect-exhausted','item-effect-target-required'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    advanceCombatAbilityWorkflow: function (requestUid, options) {
      requestUid=String(requestUid||'').slice(0,128);options=options&&typeof options==='object'?options:{};
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Этапы заклинания подтверждает мастер.','master-only',null,'Етапи закляття підтверджує майстер.');
        var abortCode='',stamp=now();
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,automation=spellAutomationApi(),resolution=request&&request.abilityResolution,workflow=resolution&&resolution.workflow;
          if(!request||request.actionKind!=='ability'||!automation||!workflow||['ability-workflow-roll-ready','ability-workflow-external-ready','ability-workflow-gate-ready','ability-workflow-step-result','ability-workflow-result'].indexOf(String(request.status||''))<0){abortCode='request-missing';return;}
          var active=(workflow.assignments||[]).find(function(assignment){return assignment&&assignment.id===workflow.activeAssignmentId&&assignment.status==='active';});
          if(options.cancel===true){
            if(active&&active.ownerUid&&active.ownerUid!==requestUid){var assigned=room.members&&room.members[active.ownerUid]&&room.members[active.ownerUid].actionRequest;if(assigned&&assigned.spellLink&&assigned.spellLink.casterUid===requestUid&&assigned.spellLink.casterRequestId===request.id)room.members[active.ownerUid].actionRequest=Object.assign({},assigned,{status:'cancelled',stage:'cancelled-by-master',resolvedAt:stamp});}
            request.status='rejected';request.stage='cancelled-by-master';request.resolvedAt=stamp;request.rollError=null;member.actionRequest=request;room.combatEvent={id:'combat-ability-workflow-cancel-'+request.id,kind:'combat-ability-cancelled',name:request.name||'Герой',portrait:request.portrait||'',text:'Мастер отменяет розыгрыш «'+String(request.ability&&request.ability.name||'заклинание')+'».',textUk:'Майстер скасовує розіграш «'+String(request.ability&&request.ability.nameUk||request.ability&&request.ability.name||'закляття')+'».',ts:stamp};room.updatedAt=stamp;if(room.combat)room.combat.updatedAt=stamp;return room;
          }
          if(request.status==='ability-workflow-external-ready'){
            var external=active&&active.ownerUid&&room.members&&room.members[active.ownerUid]&&room.members[active.ownerUid].actionRequest;
            if(!external||!external.spellLink||external.spellLink.casterUid!==requestUid||external.spellLink.casterRequestId!==request.id||external.spellLink.assignmentId!==active.id||external.status!=='resolved'||!external.result){abortCode='roll-required';return;}
            var recordedExternal=automation.recordResolutionResult(workflow,active.id,external.result);if(!recordedExternal.valid){abortCode='workflow-invalid';return;}workflow=recordedExternal.workflow;
          }else if(request.status==='ability-workflow-gate-ready'){
            if(options.accepted!==true){abortCode='gate-required';return;}
            var recordedGate=automation.recordResolutionResult(workflow,active&&active.id,{approved:true,value:String(options.value||'').slice(0,120),confirmedBy:user.uid,rolledAt:stamp});if(!recordedGate.valid){abortCode='workflow-invalid';return;}workflow=recordedGate.workflow;
          }else if(request.status==='ability-workflow-result'){
            currentRoom=room;return room;
          }
          resolution.workflow=workflow;resolution.activeRoll=null;request.abilityResolution=resolution;
          var activation=activateCombatAbilityWorkflow(room,requestUid,request,stamp,user.uid);if(!activation.ok){abortCode=activation.code;return;}
          member.actionRequest=activation.request;room.updatedAt=stamp;if(room.combat)room.combat.updatedAt=stamp;return room;
        }).then(function(result){
          if(!result||!result.committed){
            if(abortCode==='roll-required')throw roomError('Сначала дождитесь назначенного броска.','roll-required',null,'Спочатку дочекайтеся призначеного кидка.');
            if(abortCode==='gate-required')throw roomError('Подтвердите условие этого этапа.','gate-required',null,'Підтвердьте умову цього етапу.');
            if(abortCode==='request-busy')throw roomError('У выбранного игрока уже есть незавершённая заявка.','request-busy',null,'У вибраного гравця вже є незавершена заявка.');
            if(abortCode==='player-required')throw roomError('Для броска цели нужен подключённый игрок.','player-required',null,'Для кидка цілі потрібен підключений гравець.');
            if(abortCode==='master-only')throw roomError('Эта комната принадлежит другому мастеру.','master-only');
            if(abortCode==='room-not-found')throw roomError('Комната больше недоступна.','room-not-found');
            throw roomError('Этап заклинания уже изменился.','request-missing',null,'Етап закляття вже змінився.');
          }
          currentRoom=result.snapshot.val();emit();return api.getSnapshot();
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','request-missing','request-busy','player-required','roll-required','gate-required'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    prepareCombatAbilityRoll: function (requestUid, targetKey, phase, forceHit) {
      requestUid=String(requestUid||'').slice(0,128);targetKey=String(targetKey||'').slice(0,160);phase=phase==='damage'?'damage':'attack';forceHit=!!forceHit;
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Назначать бросок способности может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,ability=request&&request.ability;
          if(!request||request.actionKind!=='ability'||!ability||String(ability.automationKey||'')!=='finger-heat-v1')throw roomError('Заявка заклинания больше недоступна.','request-missing');
          var allowed=phase==='attack'?['pending','ability-attack-result','ability-damage-result']:['ability-attack-result','ability-damage-result'];
          if(allowed.indexOf(String(request.status||''))<0)throw roomError(phase==='attack'?'Бросок атаки уже назначен.':'Сначала дождитесь броска атаки.','request-missing');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order:[],actorIndex=order.findIndex(function(entry){return entry&&String(entry.uid||'')===requestUid;}),actor=actorIndex>=0?combatEntryWithRoomStatuses(room,order[actorIndex]):null,target=order.find(function(entry){return entry&&String(entry.key||'')===targetKey;}),confusionRedirect=null;
          if(!combat||!combat.active)throw roomError('Бой уже завершён.','combat-missing');
          if(!actor||!target)throw roomError('Участник или цель больше не найдены.','combat-participant-missing');
          if(phase==='attack'){
            confusionRedirect=combatConfusionTarget(room,order,actorIndex,targetKey);
            if(confusionRedirect.triggered){var confusedTarget=order.find(function(entry){return entry&&String(entry.key||'')===String(confusionRedirect.targetKey||'');});if(confusedTarget){targetKey=String(confusedTarget.key||'');target=confusedTarget;}}
          }
          var range=Math.max(0,Number(ability.rangeCells)||0),distance=combatEntryDistance(room,actor,target);
          if(range&&distance!=null&&distance>range)throw roomError((target.name||'Цель')+' слишком далеко: '+distance+' кл., дальность заклинания '+range+' кл.','combat-target-range');
          var attack=request.abilityResolution&&request.abilityResolution.attack;
          if(phase==='damage'&&!forceHit&&(!attack||!attack.success))throw roomError('При промахе бросок урона не требуется.','roll-not-required');
          var stamp=now(),nextResolution=Object.assign({},request.abilityResolution||{}, {targetKey:targetKey,targetName:target.name||'Цель',distanceCells:distance,rangeCells:range,confusionRedirected:!!(confusionRedirect&&confusionRedirect.triggered)});
          if(phase==='damage'&&forceHit&&attack)nextResolution.attack=Object.assign({},attack,{success:true,overriddenByGm:true});
          if(phase==='attack'){delete nextResolution.attack;delete nextResolution.damage;}
          var nextRequest=Object.assign({},request,{status:phase==='damage'?'ability-damage-ready':'ability-attack-ready',stage:phase==='damage'?'waiting-damage-roll':'waiting-attack-roll',abilityResolution:nextResolution,rollError:null,configuredAt:stamp});
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){
            if(!current||current.id!==request.id||current.actionKind!=='ability'||allowed.indexOf(String(current.status||''))<0)return;
            return nextRequest;
          }).then(function(transaction){
            if(!transaction||!transaction.committed)throw roomError('Состояние заявки изменилось. Откройте её снова.','request-missing');
            return firebase.update(roomRef(session.code),{updatedAt:stamp}).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
          });
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','request-missing','combat-missing','combat-participant-missing','combat-target-range','roll-not-required'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    rollCombatAbilityStage: function (requestId, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,180);simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Кубики заклинания бросает игрок.','player-only');
        var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(session.role==='master'&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          if(session.role==='player'){
            var assignedRequestUid=Object.keys(room.members||{}).find(function(uid){var candidate=room.members[uid]&&room.members[uid].actionRequest,active=candidate&&candidate.abilityResolution&&candidate.abilityResolution.activeRoll;return candidate&&candidate.id===requestId&&candidate.actionKind==='ability'&&candidate.status==='ability-workflow-roll-ready'&&active&&active.ownerRole==='player'&&String(active.ownerUid||'')===String(user.uid||'');});
            if(assignedRequestUid)requestUid=assignedRequestUid;
          }
          var member=room.members&&room.members[requestUid],request=member&&member.actionRequest,ability=request&&request.ability,status=String(request&&request.status||''),phase=status==='ability-damage-ready'?'damage':'attack';
          if(request&&request.id===requestId&&request.actionKind==='ability'&&ability&&status==='ability-workflow-roll-ready'){
            var automation=spellAutomationApi(),workflowResolution=Object.assign({},request.abilityResolution||{}),workflow=workflowResolution.workflow,active=workflow&&[].concat(workflow.assignments||[]).find(function(assignment){return assignment&&assignment.id===workflow.activeAssignmentId&&assignment.status==='active';});
            if(!automation||!workflow||!active||!active.formula)throw roomError('Этот этап заклинания уже выполнен или отменён.','request-missing');
            if(session.role==='player'&&String(active.ownerUid||'')!==String(user.uid||''))throw roomError('Этот кубик назначен другому участнику.','player-only',null,'Цей кубик призначено іншому учаснику.');
            if(session.role==='master'&&active.ownerRole!=='master')throw roomError('Этот этап должен бросить назначенный игрок.','player-only',null,'Цей етап має кинути призначений гравець.');
            var workflowCombat=room.combat,workflowOrder=workflowCombat&&Array.isArray(workflowCombat.order)?workflowCombat.order.slice():[],workflowActorIndex=workflowOrder.findIndex(function(entry){return entry&&String(entry.uid||'')===String(requestUid);}),workflowActor=workflowActorIndex>=0?workflowOrder[workflowActorIndex]:null,workflowTarget=workflowOrder.find(function(entry){return entry&&String(entry.key||'')===String(active.targetKey||'');})||workflowActor;
            if(!workflowCombat||!workflowCombat.active)throw roomError('Бой уже завершён.','combat-missing');
            if(!workflowActor||!workflowTarget)throw roomError('Участник или цель больше не найдены.','combat-participant-missing');
            workflowActor=combatEntryWithRoomStatuses(room,Object.assign({},workflowActor));workflowTarget=combatEntryWithRoomStatuses(room,Object.assign({},workflowTarget));
            var workflowStamp=now(),workflowItems=(workflow.itemLedger||[]).filter(function(item){return item&&item.selected===true&&(item.stage===active.kind||active.kind==='temp_hp'&&item.stage==='healing'||active.kind==='penalty'&&item.stage==='damage')&&(!item.targetKey||item.targetKey===active.targetKey);}),workflowRollItems=[],workflowResult={},workflowEvent={id:'combat-ability-workflow-roll-'+request.id+'-'+String(active.id||'').replace(/[^a-zA-Z0-9_-]/g,''),kind:'combat-ability-roll',phase:active.kind,stepKey:active.stepKey,assignmentId:active.id,name:(active.kind==='save'?workflowTarget:workflowActor).name||request.name||'Герой',portrait:(active.kind==='save'?workflowTarget:workflowActor).portrait||request.portrait||'',ability:ability.name||'Заклинание',actorKey:workflowActor.key||'',targetKey:workflowTarget.key||'',ts:workflowStamp};
            if(active.kind==='attack'||active.kind==='save'){
              var roller=active.kind==='save'?workflowTarget:workflowActor,opponent=active.kind==='save'?workflowActor:workflowTarget,statKey=active.kind==='attack'?(ability.attackStat||active.stat||'int'):(active.stat||ability.saveStat||'con');
              if(active.kind==='save'&&active.choose==='best'&&active.statOptions&&active.statOptions.length)statKey=active.statOptions.reduce(function(best,key){return combatStat(roller,key)>combatStat(roller,best)?key:best;},active.statOptions[0]);
              var rollerMods=combatStatusModifiers(roller),opponentMods=combatStatusModifiers(opponent),rollMode='normal',disadvantageItem=workflowItems.some(function(item){return item.operation==='impose-disadvantage';}),workflowTargetDcs=[];
              if(active.kind==='attack'){
                var workflowAttackTargets=active.compare==='multi-target-ac'?[].concat(workflowResolution.targetKeys||workflow.targetKeys||[]).map(function(key){return workflowOrder.find(function(entry){return entry&&String(entry.key||'')===String(key||'');});}).filter(Boolean).map(function(entry){return combatEntryWithRoomStatuses(room,Object.assign({},entry));}):[workflowTarget],attackContexts=workflowAttackTargets.map(function(target){var attackDistance=combatEntryDistance(room,workflowActor,target),context=combatAttackStatusContext(room,workflowActor,target,attackDistance);if(context.blocked)throw roomError(context.reasons[0],'combat-status-blocked');return context;});
                workflowTargetDcs=workflowAttackTargets.map(function(target){return{key:String(target.key||''),dc:Math.max(0,(Number(target.ac)||10)+combatStatusModifiers(target).acMod)};});
                rollMode=combatRollMode(active.rollMode||ability.attackRollMode||'normal',attackContexts.some(function(context){return context.hasAdvantage;}),disadvantageItem||rollerMods.hasDisadvantage||attackContexts.some(function(context){return context.hasDisadvantage;})||combatStatusLevel(roller,'exhausted')>=3);
              }else{
                var metalText=[roller.armorMaterial,roller.armorType,roller.equipmentText].concat(roller.armor||[],roller.equipment||[]).map(function(value){return value&&typeof value==='object'?(value.material||value.type||value.name||value.label):value;}).join(' ').toLowerCase(),metalPenalty=ability.metalArmorDisadvantage&&(roller.heavyArmor===true||/metal|steel|iron|plate|chain|металл|сталь|желез|лат|кольч|метал|заліз|панцир/.test(metalText));
                rollMode=combatRollMode(active.rollMode||ability.saveRollMode,false,disadvantageItem||metalPenalty||rollerMods.hasDisadvantage||rollerMods.saveDisadvantage||(statKey==='dex'&&rollerMods.dexSaveDisadvantage)||combatStatusLevel(roller,'exhausted')>=3);
              }
              var workflowLearningAttackPenalty=active.kind==='attack'?combatLearningAttackPenalty(roller):0,workflowFirst=rollDie(20),workflowSecond=rollMode==='normal'?null:rollDie(20),workflowNatural=workflowSecond==null?workflowFirst:(rollMode==='advantage'?Math.max(workflowFirst,workflowSecond):Math.min(workflowFirst,workflowSecond)),workflowRolls=workflowSecond==null?[workflowFirst]:[workflowFirst,workflowSecond],workflowModifier=combatStat(roller,statKey)+(active.kind==='attack'?rollerMods.attackMod:0)+(Number(active.bonus)||0)+workflowLearningAttackPenalty,bonusDice=[],bonusTotal=0;
              workflowItems.filter(function(item){return item.operation==='add-die-to-spell-attack-roll'||item.operation==='add-attack-bonus';}).forEach(function(item){if(item.dice){var bonus=rollFormula(item.dice||'',false);bonusDice=bonusDice.concat(bonus.rolls||[]);bonusTotal+=Number(bonus.total)||0;}bonusTotal+=Number(item.value)||0;});
              var workflowDc=active.compare==='multi-target-ac'&&workflowTargetDcs.length?Math.min.apply(Math,workflowTargetDcs.map(function(targetDc){return targetDc.dc;})):active.compare==='target-ac'?Math.max(0,(Number(workflowTarget.ac)||10)+opponentMods.acMod):Math.max(1,Number(active.dc)||Number(ability.saveDC)||10),workflowTotal=workflowNatural+workflowModifier+bonusTotal,workflowSuccess=workflowNatural===20||(workflowNatural!==1&&workflowTotal>=workflowDc);
              workflowResult={roll:workflowNatural,rolls:workflowRolls,rollMode:rollMode,modifier:workflowModifier,itemBonus:bonusTotal,itemBonusRolls:bonusDice,total:workflowTotal,dc:workflowDc,targetDcs:workflowTargetDcs,success:workflowSuccess,critical:workflowNatural===20,stat:statKey,learningAttackPenalty:workflowLearningAttackPenalty,rolledAt:workflowStamp};
              workflowRollItems=workflowRolls.map(function(value){return{sides:20,value:value,total:value+workflowModifier,statLabel:active.kind==='save'?'Спасбросок':'Атака заклинанием',outcome:value===20?'critical-success':value===1?'critical-fail':'',kept:value===workflowNatural,rollMode:rollMode};});
              bonusDice.forEach(function(value){workflowRollItems.push({sides:4,value:value,total:value,statLabel:'Бонус предмета',scoreKind:'bonus'});});
              var workflowAttackLabel=ability.weaponMode?'Атака оружием':'Атака заклинанием',workflowAttackLabelUk=ability.weaponMode?'Атака зброєю':'Атака закляттям';workflowEvent.text=(active.kind==='save'?'Спасбросок':workflowAttackLabel)+' «'+(ability.name||'заклинание')+'»: '+workflowTotal+' против '+workflowDc+' — '+(workflowSuccess?'успех':'провал');workflowEvent.textUk=(active.kind==='save'?'Ряткидок':workflowAttackLabelUk)+' «'+(ability.nameUk||ability.name||'закляття')+'»: '+workflowTotal+' проти '+workflowDc+' — '+(workflowSuccess?'успіх':'провал');workflowEvent.roll=workflowNatural;workflowEvent.rolls=workflowRolls;workflowEvent.rollMode=rollMode;workflowEvent.modifier=workflowModifier;workflowEvent.learningAttackPenalty=workflowLearningAttackPenalty;workflowEvent.itemBonus=bonusTotal;workflowEvent.total=workflowTotal;workflowEvent.dc=workflowDc;workflowEvent.success=workflowSuccess;
              if(workflowLearningAttackPenalty&&active.kind==='attack'){var consumedWorkflowLearningEffects=combatConsumeLearningAttackPenalty(workflowActor);workflowOrder[workflowActorIndex]=workflowActor;workflowResult.consumedLearningEffects=consumedWorkflowLearningEffects.map(function(effect){return String(effect.id||'');});}
            }else{
              var criticalSource=(workflow.assignments||[]).filter(function(assignment){return assignment&&assignment.stepKey==='attack'&&assignment.status==='resolved';})[0],formulaResult=rollFormulaWithMode(active.formula,!!(criticalSource&&criticalSource.result&&criticalSource.result.critical&&active.kind==='damage'),active.rollMode||ability.damageRollMode||'normal'),formulaRolls=(formulaResult.rolls||[]).slice(),formulaTotal=Number(formulaResult.total)||0,formulaModifier=(active.addStat?combatStat(workflowActor,active.addStat):0)+(ability.weaponMode&&active.kind==='damage'?combatStatusModifiers(workflowActor).damageMod:0),bonusFormulaRolls=[],bonusFormulaRollItems=[];
              workflowItems.forEach(function(item){
                if(item.operation==='reroll-one-healing-die-keep-higher'&&formulaRolls.length){var formulaMatch=String(active.formula||'').match(/d(4|6|8|10|12|20|100)/i),reroll=rollDie(Number(formulaMatch&&formulaMatch[1])||6),lowest=Math.min.apply(Math,formulaRolls),lowestIndex=formulaRolls.indexOf(lowest);if(reroll>lowest){formulaTotal+=reroll-lowest;formulaRolls[lowestIndex]=reroll;}bonusFormulaRolls.push(reroll);}
                else if(item.dice){var extra=rollFormula(item.dice,false),extraMatch=String(item.dice||'').match(/d(4|6|8|10|12|20|100)/i),extraSides=Number(extraMatch&&extraMatch[1])||6;formulaTotal+=Number(extra.total)||0;bonusFormulaRolls=bonusFormulaRolls.concat(extra.rolls||[]);(extra.rolls||[]).forEach(function(value){bonusFormulaRollItems.push({sides:extraSides,value:value,total:value,statLabel:'Бонус предмета · '+String(item.sourceName||'Предмет'),scoreKind:active.kind==='healing'?'healing':'damage'});});}
                if(item.operation==='add-flat-damage')formulaTotal+=Number(item.value)||0;
              });
              formulaTotal=Math.max(0,formulaTotal+formulaModifier);workflowResult={formula:active.formula,rolls:formulaRolls.concat(bonusFormulaRolls),baseRolls:formulaResult.rolls||[],discardedRolls:formulaResult.discardedRolls||[],discardedTotal:formulaResult.discardedTotal==null?null:Number(formulaResult.discardedTotal)||0,alternatives:formulaResult.alternatives||[],rollMode:formulaResult.rollMode||'normal',bonusRolls:bonusFormulaRolls,rolledTotal:formulaTotal,total:formulaTotal,modifier:formulaModifier,baseDamage:formulaTotal,damage:formulaTotal,critical:!!(criticalSource&&criticalSource.result&&criticalSource.result.critical),rolledAt:workflowStamp};
              var workflowFormulaMatch=String(active.formula||'').match(/d(4|6|8|10|12|20|100)/i),workflowSides=Number(workflowFormulaMatch&&workflowFormulaMatch[1])||6,workflowScoreKind=active.kind==='healing'?'healing':active.kind==='duration'?'duration':'damage',workflowFormulaLabel=active.kind==='healing'?'Лечение':active.kind==='temp_hp'?'Временные HP':active.kind==='duration'?'Длительность':'Урон';workflowRollItems=formulaRolls.map(function(value){return{sides:workflowSides,value:value,total:value,statLabel:workflowFormulaLabel+' · '+(ability.name||'Заклинание'),scoreKind:workflowScoreKind};}).concat(bonusFormulaRollItems);
              (formulaResult.discardedRolls||[]).forEach(function(value){workflowRollItems.push({sides:workflowSides,value:value,total:value,statLabel:'Отброшенный пул · '+(ability.name||'Заклинание'),scoreKind:workflowScoreKind,kept:false,rollMode:formulaResult.rollMode||'normal'});});
              workflowEvent.text='Бросок этапа «'+String(active.stepKey||active.kind)+'» для «'+(ability.name||'заклинание')+'»: '+formulaTotal;workflowEvent.textUk='Кидок етапу «'+String(active.stepKey||active.kind)+'» для «'+(ability.nameUk||ability.name||'закляття')+'»: '+formulaTotal;workflowEvent.damageFormula=active.formula;workflowEvent.damageRolls=formulaRolls;workflowEvent.total=formulaTotal;
            }
            workflowResult.itemModifiers=workflowItems.map(function(item){return{id:item.id,sourceName:item.sourceName,operation:item.operation,dice:item.dice,value:Number(item.value)||0};});
            var recorded=automation.recordResolutionResult(workflow,active.id,workflowResult);if(!recorded.valid)throw roomError('Этот этап уже выполнен или отменён.','request-missing');
            workflowResolution.workflow=recorded.workflow;workflowResolution.activeRoll=null;workflowResolution.rollItems=workflowRollItems;
            var workflowNextRequest=Object.assign({},request,{status:'ability-workflow-step-result',stage:'workflow-step-result',abilityResolution:workflowResolution,resultAt:workflowStamp});
            return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){if(!current||current.id!==request.id||current.status!==status)return;return workflowNextRequest;}).then(function(transaction){
              if(!transaction||!transaction.committed)throw roomError('Этот этап уже выполнен или отменён.','request-missing');
              var workflowUpdates={combatEvent:workflowEvent,updatedAt:workflowStamp};workflowUpdates['combat/updatedAt']=workflowStamp;if(workflowResult.consumedLearningEffects&&workflowResult.consumedLearningEffects.length){workflowUpdates['combat/order']=workflowOrder;workflowUpdates['members/'+requestUid+'/character/spellLearningEffects']=workflowActor.spellLearningEffects||[];workflowUpdates['members/'+requestUid+'/character/revision']=firebase.increment(1);workflowUpdates['members/'+requestUid+'/character/updatedAt']=workflowStamp;workflowUpdates['members/'+requestUid+'/character/updatedBy']=user.uid;workflowUpdates['members/'+requestUid+'/character/source']='learning-attack-penalty-consumed';}return firebase.update(roomRef(session.code),workflowUpdates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
            });
          }
          if(!request||request.id!==requestId||request.actionKind!=='ability'||!ability||String(ability.automationKey||'')!=='finger-heat-v1'||['ability-attack-ready','ability-damage-ready'].indexOf(status)<0)throw roomError('Этот бросок уже выполнен или отменён.','request-missing');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order:[],actor=order.find(function(entry){return entry&&String(entry.uid||'')===requestUid;}),resolution=Object.assign({},request.abilityResolution||{}),target=order.find(function(entry){return entry&&String(entry.key||'')===String(resolution.targetKey||'');});
          if(!combat||!combat.active)throw roomError('Бой уже завершён.','combat-missing');
          if(!actor||!target)throw roomError('Участник или цель больше не найдены.','combat-participant-missing');
          var range=Math.max(0,Number(ability.rangeCells)||0),distance=combatEntryDistance(room,actor,target);if(range&&distance!=null&&distance>range)throw roomError((target.name||'Цель')+' слишком далеко: '+distance+' кл., дальность заклинания '+range+' кл.','combat-target-range');
          var actorModifiers=combatStatusModifiers(actor),targetModifiers=combatStatusModifiers(target),stamp=now(),rollItems=[],event={id:'combat-ability-roll-'+request.id+'-'+phase,kind:'combat-ability-roll',phase:phase,name:actor.name||request.name||'Герой',portrait:actor.portrait||request.portrait||'',ability:ability.name||'Заклинание',actorKey:actor.key||'',targetKey:target.key||'',ts:stamp};
          if(phase==='attack'){
            var stageAttackStatus=combatAttackStatusContext(room,actor,target,distance);
            if(stageAttackStatus.blocked)throw roomError(stageAttackStatus.reasons[0],'combat-status-blocked');
            var modifier=combatStat(actor,ability.attackStat||'int')+actorModifiers.attackMod,mode=combatRollMode('normal',stageAttackStatus.hasAdvantage,actorModifiers.hasDisadvantage||stageAttackStatus.hasDisadvantage||combatStatusLevel(actor,'exhausted')>=3),first=rollDie(20),second=mode==='normal'?null:rollDie(20),natural=second==null?first:(mode==='advantage'?Math.max(first,second):Math.min(first,second)),dc=Math.max(0,(Number(target.ac)||10)+targetModifiers.acMod),total=natural+modifier,success=natural===20||(natural!==1&&total>=dc),rolls=second==null?[first]:[first,second];
            resolution.attack={roll:natural,rolls:rolls,rollMode:mode,modifier:modifier,total:total,dc:dc,success:success,critical:natural===20,rolledAt:stamp};
            rollItems=rolls.map(function(value){return{sides:20,value:value,total:value+modifier,statLabel:'Атака заклинанием',outcome:value===20?'critical-success':value===1?'critical-fail':'',kept:value===natural,rollMode:mode};});
            event.text=(resolution.confusionRedirected?'Замешательство меняет цель. ':'')+(success?'Попадание':'Промах')+': '+(ability.name||'заклинание')+' по цели '+(target.name||'Цель');event.roll=natural;event.rolls=rolls;event.rollMode=mode;event.modifier=modifier;event.total=total;event.dc=dc;event.success=success;event.critical=natural===20;
          }else{
            var attack=resolution.attack;if(!attack||!attack.success)throw roomError('При промахе бросок урона не требуется.','roll-not-required');
            var damageRoll=rollFormula(ability.damageFormula||'',!!attack.critical),baseDamage=Math.max(0,(Number(damageRoll.total)||0)+actorModifiers.damageMod),damage=baseDamage,damageType=String(ability.damageType||''),stageVulnerable=combatHasDamageTrait(target.vulnerabilities,damageType)||combatStatusDamageTraits(target,damageType).vulnerable;
            var stageStatusTraits=combatStatusDamageTraits(target,damageType),stageResisted=combatHasDamageTrait(target.resistances,damageType)||stageStatusTraits.resisted;if(combatHasDamageTrait(target.immunities,damageType))damage=0;else if(stageResisted&&!stageVulnerable)damage=Math.floor(damage/2);else if(stageVulnerable&&!stageResisted)damage*=2;
            resolution.damage={formula:damageRoll.formula||ability.damageFormula||'',rolls:damageRoll.rolls||[],rolledTotal:Number(damageRoll.total)||0,modifier:actorModifiers.damageMod,baseDamage:baseDamage,damage:damage,rolledAt:stamp};
            var match=String(ability.damageFormula||'').match(/d(4|6|8|10|12|20|100)/i),sides=Number(match&&match[1])||6;rollItems=(damageRoll.rolls||[]).map(function(value){return{sides:sides,value:value,total:value,statLabel:'Урон · '+(ability.name||'Заклинание'),scoreKind:'damage'};});
            event.text='Бросок урона «'+(ability.name||'заклинание')+'»: '+damage;event.damage=damage;event.damageFormula=ability.damageFormula||'';event.damageRolls=damageRoll.rolls||[];
          }
          resolution.targetKey=target.key||'';resolution.targetName=target.name||'Цель';resolution.distanceCells=distance;resolution.rangeCells=range;resolution.rollItems=rollItems;
          var nextRequest=Object.assign({},request,{status:phase==='damage'?'ability-damage-result':'ability-attack-result',stage:phase==='damage'?'damage-result':'attack-result',abilityResolution:resolution,resultAt:stamp});
          return firebase.runTransaction(firebase.ref(db,'rooms/'+session.code+'/members/'+requestUid+'/actionRequest'),function(current){if(!current||current.id!==request.id||current.status!==status)return;return nextRequest;}).then(function(transaction){
            if(!transaction||!transaction.committed)throw roomError('Этот бросок уже выполнен или отменён.','request-missing');
            var updates={combatEvent:event,updatedAt:stamp};updates['combat/updatedAt']=stamp;return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
          });
        });
      }).catch(function(error){if(error&&['player-only','master-only','room-not-found','request-missing','combat-missing','combat-participant-missing','combat-target-range','combat-status-blocked','roll-not-required'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    resolveCombatAbility: function (requestUid, targetKeys, overrides) {
      requestUid=String(requestUid||'').slice(0,128);targetKeys=(Array.isArray(targetKeys)?targetKeys:[targetKeys]).map(function(key){return String(key||'').slice(0,160);}).filter(Boolean).filter(function(key,index,list){return list.indexOf(key)===index;}).slice(0,30);overrides=overrides&&typeof overrides==='object'?overrides:{};
      var masterActorKey=String(overrides.masterActorKey||'').slice(0,160),masterAbility=overrides.masterAbility&&typeof overrides.masterAbility==='object'?Object.assign({},overrides.masterAbility):null,masterControlled=!!(masterActorKey&&masterAbility),abilityOwnerKey=requestUid||masterActorKey;
      var castDiagnostic=null;
      var castWriteCommitted=false;
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Разыгрывать способности может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var member=room.members&&room.members[requestUid],request=masterControlled?{id:'master-ability-'+now()+'-'+Math.random(),actionKind:'ability',status:'pending',name:'',portrait:'',target:masterAbility.targeting||null,ability:masterAbility}:member&&member.actionRequest,ability=request&&request.ability;
          var requestStatus=String(request&&request.status||''),workflowStaged=!!(ability&&request&&request.abilityResolution&&request.abilityResolution.workflow&&spellResolutionPlanFor(ability)),legacyFingerStaged=!!(ability&&!workflowStaged&&String(ability.automationKey||'')==='finger-heat-v1'&&String(ability.playbackMode||'')!=='instant'),stagedAutomation=workflowStaged||legacyFingerStaged;
          if(!request||!ability||(workflowStaged?requestStatus!=='ability-workflow-result':legacyFingerStaged?['ability-attack-result','ability-damage-result'].indexOf(requestStatus)<0:requestStatus!=='pending'))throw roomError(stagedAutomation?'Сначала выполните назначенные броски заклинания.':'Заявка способности уже обработана.','request-missing');
          castDiagnostic={id:String(request.id||''),kind:String(ability.kind||'ability'),name:String(ability.name||''),targetUid:abilityOwnerKey,targetCount:targetKeys.length,targetKeys:targetKeys.slice()};
          appendOperationEvent('ability-cast',castDiagnostic.id,'resolving',castDiagnostic);
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length)throw roomError('Разыграть способность можно только в активном бою.','combat-missing');
          var actorIndex=order.findIndex(function(entry){return entry&&(masterControlled?String(entry.key||'')===masterActorKey:entry.uid===requestUid);}),targetIndexes=targetKeys.map(function(key){return order.findIndex(function(entry){return entry&&entry.key===key;});});
          if(actorIndex<0)throw roomError('Участник способности не найден.','combat-participant-missing');
          if(masterControlled&&actorIndex!==Math.max(0,Math.min(order.length-1,Number(combat.turnIndex)||0)))throw roomError('Заклинание существа можно разыграть только в его ход.','combat-turn-mismatch',null,'Закляття істоти можна розіграти лише в її хід.');
          var actor=combatEntryWithRoomStatuses(room,Object.assign({},order[actorIndex]));
          if(Number(actor.hp==null?actor.hpMax:actor.hp)<=0)throw roomError('Участник с 0 HP не может применять способности и заклинания.','combat-zero-hp');
          function safeFormula(value){value=String(value||'').trim().slice(0,18);return /^\d{1,2}d(?:4|6|8|10|12|20|100)(?:\s*[+-]\s*\d{1,3})?$/.test(value)?value.replace(/\s+/g,''):'';}
          function safeStat(value,fallback){value=String(value||'').toLowerCase();return ['str','dex','int','cha','per','con'].indexOf(value)>=0?value:fallback;}
          var effect=Object.assign({},ability),allowedModes=['utility','attack','save'],baseStatuses=Array.isArray(effect.statuses)?effect.statuses:String(effect.statuses||'').split(',');effect.resolutionMode=allowedModes.indexOf(overrides.resolutionMode)>=0?overrides.resolutionMode:(allowedModes.indexOf(effect.resolutionMode)>=0?effect.resolutionMode:'utility');effect.attackStat=safeStat(overrides.attackStat,effect.attackStat||'int');effect.saveStat=safeStat(overrides.saveStat,effect.saveStat||'con');effect.saveDC=overrides.saveDC===''||overrides.saveDC==null?effect.saveDC:Math.max(1,Math.min(99,Number(overrides.saveDC)||10));effect.damageFormula=safeFormula(overrides.damageFormula==null?effect.damageFormula:overrides.damageFormula);effect.healFormula=safeFormula(overrides.healFormula==null?effect.healFormula:overrides.healFormula);effect.tempHpFormula=safeFormula(overrides.tempHpFormula==null?effect.tempHpFormula:overrides.tempHpFormula);effect.tempHpFixed=Math.max(0,Math.min(999,Number(overrides.tempHpFixed==null?effect.tempHpFixed:overrides.tempHpFixed)||0));effect.collisionDamageFormula=safeFormula(overrides.collisionDamageFormula==null?effect.collisionDamageFormula:overrides.collisionDamageFormula);effect.damageType=String(overrides.damageType==null?effect.damageType:overrides.damageType).trim().slice(0,32);effect.energyResistance=['fire','cold','elec','acid','poison','sound'].indexOf(String(overrides.energyResistance||effect.energyResistance||''))>=0?String(overrides.energyResistance||effect.energyResistance):'';effect.energyLabel=String(overrides.energyLabel||effect.energyLabel||'').slice(0,60);effect.energyLabelUk=String(overrides.energyLabelUk||effect.energyLabelUk||effect.energyLabel||'').slice(0,60);effect.zoneKind=String(overrides.zoneKind||effect.zoneKind||'')==='silence'?'silence':'';effect.movementKind=String(overrides.movementKind||effect.movementKind||'')==='magical'?'magical':'';effect.teleportCells=Math.max(0,Math.min(30,Number(overrides.teleportCells==null?effect.teleportCells:overrides.teleportCells)||0));effect.smokeRadius=Math.max(0,Math.min(5,Number(overrides.smokeRadius==null?effect.smokeRadius:overrides.smokeRadius)||0));effect.pullTowardPoint=overrides.pullTowardPoint==null?effect.pullTowardPoint===true:overrides.pullTowardPoint===true;effect.pullCells=Math.max(0,Math.min(5,Number(overrides.pullCells==null?effect.pullCells:overrides.pullCells)||0));effect.halfOnSave=overrides.halfOnSave==null?!!effect.halfOnSave:!!overrides.halfOnSave;effect.durationRounds=Math.max(0,Math.min(99,Number(overrides.durationRounds==null?effect.durationRounds:overrides.durationRounds)||0));effect.concentration=overrides.concentration==null?!!effect.concentration:!!overrides.concentration;effect.saveRollMode=['advantage','disadvantage'].indexOf(overrides.saveRollMode)>=0?overrides.saveRollMode:(['advantage','disadvantage'].indexOf(effect.saveRollMode)>=0?effect.saveRollMode:'normal');var prescribedEffectStatuses=effect.playbackVariant==='pull'||String(effect.automationKey||'')==='misty-transition-v1'?[]:combatAutomationPrescribedStatusKeys(effect);effect.statuses=sanitizeAbilityStatusKeys((Array.isArray(overrides.statuses)?overrides.statuses:String(overrides.statuses==null?baseStatuses.join(','):overrides.statuses).split(',')).concat(prescribedEffectStatuses),12);effect.areaMode=['circle','line','cone'].indexOf(overrides.areaMode)>=0?overrides.areaMode:'manual';effect.areaRadius=Math.max(1,Math.min(30,Number(overrides.areaRadius)||Number(effect.aoeRadius)||1));effect.areaWidth=Math.max(1,Math.min(12,Number(overrides.areaWidth)||1));effect.areaAnchorKey=String(overrides.areaAnchorKey||'').slice(0,160);
          effect.successDamageFormula=safeFormula(overrides.successDamageFormula==null?effect.successDamageFormula:overrides.successDamageFormula);effect.failDamageFormula=safeFormula(overrides.failDamageFormula==null?effect.failDamageFormula:overrides.failDamageFormula);effect.penaltyFormula=safeFormula(overrides.penaltyFormula==null?effect.penaltyFormula:overrides.penaltyFormula);effect.removeStatus=normalizeCombatStatusKey(overrides.removeStatus==null?effect.removeStatus:overrides.removeStatus);effect.sourceDamageFormula=safeFormula(overrides.sourceDamageFormula==null?effect.sourceDamageFormula:overrides.sourceDamageFormula);effect.sourceDamageStat=safeStat(overrides.sourceDamageStat,effect.sourceDamageStat||'int');effect.sourceDamageUnresistable=overrides.sourceDamageUnresistable==null?effect.sourceDamageUnresistable===true:overrides.sourceDamageUnresistable===true;effect.healMultiplier=Math.max(0,Math.min(5,Number(overrides.healMultiplier==null?effect.healMultiplier:overrides.healMultiplier)||0));effect.selfHealMultiplier=Math.max(0,Math.min(5,Number(overrides.selfHealMultiplier==null?effect.selfHealMultiplier:overrides.selfHealMultiplier)||0));effect.martyrHpThreshold=Math.max(0,Math.min(10,Number(overrides.martyrHpThreshold==null?effect.martyrHpThreshold:overrides.martyrHpThreshold)||0));effect.martyrHealMultiplier=Math.max(0,Math.min(5,Number(overrides.martyrHealMultiplier==null?effect.martyrHealMultiplier:overrides.martyrHealMultiplier)||0));effect.saveStatOptions=(Array.isArray(overrides.saveStatOptions)?overrides.saveStatOptions:Array.isArray(effect.saveStatOptions)?effect.saveStatOptions:[]).map(function(stat){return safeStat(stat,'');}).filter(Boolean).slice(0,3);effect.saveStatMode=String(overrides.saveStatMode||effect.saveStatMode||'')==='best'?'best':'';effect.metalArmorDisadvantage=overrides.metalArmorDisadvantage==null?effect.metalArmorDisadvantage===true:overrides.metalArmorDisadvantage===true;effect.severeFailureMargin=Math.max(0,Math.min(20,Number(overrides.severeFailureMargin==null?effect.severeFailureMargin:overrides.severeFailureMargin)||0));effect.secondarySaveStat=safeStat(overrides.secondarySaveStat,effect.secondarySaveStat||'con');effect.secondarySaveDC=Math.max(0,Math.min(40,Number(overrides.secondarySaveDC==null?effect.secondarySaveDC:overrides.secondarySaveDC)||0));effect.areaMode=['circle','square','line','cone'].indexOf(overrides.areaMode)>=0?overrides.areaMode:'manual';effect.areaWidth=Math.max(.5,Math.min(12,Number(overrides.areaWidth)||Number(effect.areaWidth)||1));
          var rawAreaPoint=overrides.areaAnchorPoint&&typeof overrides.areaAnchorPoint==='object'?overrides.areaAnchorPoint:null;
          effect.areaAnchorPoint=rawAreaPoint&&rawAreaPoint.x!=null&&rawAreaPoint.y!=null?{x:Math.max(0,Math.min(100,Number(rawAreaPoint.x)||0)),y:Math.max(0,Math.min(100,Number(rawAreaPoint.y)||0))}:null;
          var approvedResults={},workflowApproval=workflowStaged?combatAbilityWorkflowApproved(request,targetKeys):null;
          var rawApproved=workflowApproval?workflowApproval.results:overrides.approvedResults;
          if(stagedAutomation&&Array.isArray(rawApproved))rawApproved.slice(0,30).forEach(function(raw){
            if(!raw||typeof raw!=='object')return;var key=String(raw.key||'').slice(0,160);if(!key)return;
            var approvedStatuses=sanitizeAbilityStatusKeys(raw.statuses,6),prescribedStatuses=combatAutomationPrescribedStatusKeys(effect),approvedConditionalSave=raw.conditionalSave&&typeof raw.conditionalSave==='object'?raw.conditionalSave:null,approvedConditionalFailed=approvedConditionalSave&&approvedConditionalSave.success===false,approvedStatusDuration=Math.max(0,Math.min(99,Math.floor(Number(raw.statusDuration)||0)));
            approvedResults[key]={key:key,roll:raw.roll==null?null:Math.max(1,Math.min(20,Math.floor(Number(raw.roll)||1))),rolls:(Array.isArray(raw.rolls)?raw.rolls:raw.roll==null?[]:[raw.roll]).map(function(value){return Math.max(1,Math.min(20,Math.floor(Number(value)||1)));}).slice(0,2),rollMode:['normal','advantage','disadvantage'].indexOf(raw.rollMode)>=0?raw.rollMode:'normal',modifier:Math.max(-99,Math.min(99,Math.floor(Number(raw.modifier)||0))),itemBonus:Math.max(-99,Math.min(99,Math.floor(Number(raw.itemBonus)||0))),total:Math.max(-99,Math.min(199,Math.floor(Number(raw.total)||0))),dc:Math.max(0,Math.min(199,Math.floor(Number(raw.dc)||0))),success:!!raw.success,rawDamage:Math.max(0,Math.min(999,Math.floor(Number(raw.rawDamage==null?raw.damage:raw.rawDamage)||0))),damage:Math.max(0,Math.min(999,Math.floor(Number(raw.damage)||0))),damageRolls:(Array.isArray(raw.damageRolls)?raw.damageRolls:[]).map(function(value){return Math.max(1,Math.min(100,Math.floor(Number(value)||1)));}).slice(0,40),heal:Math.max(0,Math.min(999,Math.floor(Number(raw.heal)||0))),healRolls:(Array.isArray(raw.healRolls)?raw.healRolls:[]).map(function(value){return Math.max(1,Math.min(100,Math.floor(Number(value)||1)));}).slice(0,40),tempHp:Math.max(0,Math.min(999,Math.floor(Number(raw.tempHp)||0))),tempHpRolls:(Array.isArray(raw.tempHpRolls)?raw.tempHpRolls:[]).map(function(value){return Math.max(1,Math.min(100,Math.floor(Number(value)||1)));}).slice(0,40),attackPenalty:Math.max(0,Math.min(999,Math.floor(Number(raw.attackPenalty)||0))),penaltyRolls:(Array.isArray(raw.penaltyRolls)?raw.penaltyRolls:[]).map(function(value){return Math.max(1,Math.min(100,Math.floor(Number(value)||1)));}).slice(0,40),secondarySave:raw.secondarySave&&typeof raw.secondarySave==='object'?raw.secondarySave:null,secondaryConsequence:['drop-item','lose-concentration'].indexOf(String(raw.secondaryConsequence||''))>=0?String(raw.secondaryConsequence):'',conditionalSave:approvedConditionalSave,statusDuration:approvedConditionalFailed?approvedStatusDuration:0,statuses:(effect.conditionalStatusSaveStep?raw.success&&approvedConditionalFailed:(effect.resolutionMode==='save'?!raw.success:raw.success))?sanitizeAbilityStatusKeys(prescribedStatuses.concat(approvedStatuses),12):[]};
          });
          if(legacyFingerStaged){
            var stagedResolution=request.abilityResolution||{},stagedAttack=stagedResolution.attack,stagedDamage=stagedResolution.damage,stagedApproved=approvedResults[String(stagedResolution.targetKey||'')];
            if(!stagedAttack)throw roomError('Сначала игрок должен бросить d20.','roll-required');
            if(stagedApproved&&stagedApproved.success&&!stagedDamage)throw roomError('После попадания игрок должен бросить кубик урона.','roll-required');
            if(!stagedApproved)throw roomError('Утверждённый итог отсутствует. Откройте заявку снова.','combat-ability-preview-invalid');
            stagedApproved.roll=stagedAttack.roll;stagedApproved.rolls=(stagedAttack.rolls||[stagedAttack.roll]).slice(0,2);stagedApproved.rollMode=stagedAttack.rollMode||'normal';stagedApproved.modifier=Number(stagedAttack.modifier)||0;stagedApproved.total=Number(stagedAttack.total)||0;stagedApproved.dc=Number(stagedAttack.dc)||0;stagedApproved.damageRolls=stagedDamage&&Array.isArray(stagedDamage.rolls)?stagedDamage.rolls.slice(0,24):[];
          }
          var areaAnchorIndex=-1,areaAnchorEntry=null;
          if(effect.areaMode!=='manual'){
            areaAnchorIndex=order.findIndex(function(entry){return entry&&entry.key===effect.areaAnchorKey;});
            areaAnchorEntry=effect.areaAnchorPoint?{scenePoint:effect.areaAnchorPoint}:(areaAnchorIndex>=0?order[areaAnchorIndex]:null);
            if(!areaAnchorEntry||!combatEntryPoint(room,areaAnchorEntry))throw roomError('Центр или направление области не найдено на карте.','combat-area-anchor');
            targetIndexes=order.map(function(entry,index){if((effect.areaMode==='line'||effect.areaMode==='cone')&&index===actorIndex)return-1;return combatAreaContains(room,effect.areaMode,order[actorIndex],areaAnchorEntry,entry,effect.areaRadius,effect.areaWidth)?index:-1;}).filter(function(index){return index>=0;});
            targetKeys=targetIndexes.map(function(index){return order[index].key;});
          }
          if(String(effect.automationKey||'')==='misty-transition-v1'&&effect.smokeRadius>0){
            order.forEach(function(entry,index){if(index===actorIndex||targetIndexes.indexOf(index)>=0||!entry)return;var actorEnemy=String(actor.kind||'')==='enemy',targetEnemy=String(entry.kind||'')==='enemy',distance=combatEntryDistance(room,actor,entry);if(actorEnemy!==targetEnemy&&distance!=null&&distance<=effect.smokeRadius)targetIndexes.push(index);});
            targetKeys=targetIndexes.map(function(index){return String(order[index].key||'');});
          }
          var abilityConfusion={triggered:false,targetKey:targetKeys[0]||''};
          if(!stagedAutomation&&effect.areaMode==='manual'&&effect.resolutionMode==='attack'&&targetIndexes.length===1&&targetIndexes[0]>=0){
            abilityConfusion=combatConfusionTarget(room,order,actorIndex,targetKeys[0]);
            if(abilityConfusion.triggered){var confusedIndex=order.findIndex(function(entry){return entry&&String(entry.key||'')===String(abilityConfusion.targetKey||'');});if(confusedIndex>=0){targetIndexes=[confusedIndex];targetKeys=[String(order[confusedIndex].key||'')];}}
          }
          if((!targetIndexes.length&&!effect.zoneKind)||targetIndexes.some(function(index){return index<0;}))throw roomError('Цели способности не найдены.','combat-participant-missing');
          if(String(effect.automationKey||'')==='salvation-touch-v1'){
            var invalidSalvationTarget=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}).find(function(target){
              var identity=[target&&target.kind,target&&target.name,target&&target.sourceRef&&target.sourceRef.type,target&&target.sourceRef&&target.sourceRef.name].join(' ').toLowerCase(),targetStatuses=[].concat(target&&target.statuses||[],target&&target.statusEffects||[]).map(normalizeCombatStatusKey);
              return !target||String(target.kind||'')==='enemy'||Number(target.hp==null?target.hpMax:target.hp)<=0||targetStatuses.indexOf('dead')>=0||/undead|нежит|скел|зомби/.test(identity);
            });
            if(invalidSalvationTarget)throw roomError('«Касание Спасения» действует только на живого союзника.','combat-target-invalid',null,'«Дотик Спасіння» діє лише на живого союзника.');
          }
          if(String(effect.automationKey||'')==='lightning-lasso-v1'){
            var invalidLassoTarget=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}).find(function(target){
              var identity=[target&&target.kind,target&&target.name,target&&target.nameUk,target&&target.sourceRef&&target.sourceRef.type,target&&target.sourceRef&&target.sourceRef.name].join(' ').toLowerCase(),size=String(target&&(target.sizeCategory||target.size||target.sourceRef&&target.sourceRef.size)||'').toLowerCase(),statuses=[].concat(target&&target.statuses||[],target&&target.statusEffects||[]).map(normalizeCombatStatusKey);
              if(/ghost|призрак|привид|дух|amorph|аморф|ethereal|бестелес/.test(identity)||statuses.some(function(status){return /fly|flying|flight|пол[её]т|летуч|літа/.test(String(status||''));}))return true;
              if(/large|huge|gargant|крупн|больш|велет|велик/.test(size))return true;
              if(effect.playbackVariant==='pull'&&/medium|средн|середн/.test(size))return true;
              return false;
            });
            if(invalidLassoTarget)throw roomError('«Лассо Молнии» не действует на эту цель: нужна малая или средняя наземная материальная цель.','combat-target-invalid',null,'«Ласо Блискавки» не діє на цю ціль: потрібна мала або середня наземна матеріальна ціль.');
          }
          if(String(effect.automationKey||'')==='psychic-screech-v1'){var invalidPsychicTarget=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}).find(function(target){var identity=[target&&target.kind,target&&target.name,target&&target.nameUk,target&&target.sourceRef&&target.sourceRef.type,target&&target.sourceRef&&target.sourceRef.name].join(' ').toLowerCase();return /construct|конструкт|голем|mindless|безразум|бездум/.test(identity)||combatStatusKeys(target).indexOf('mindless')>=0;});if(invalidPsychicTarget)throw roomError('«Психический Визг» действует только на разумную цель.','combat-target-invalid',null,'«Психічний Вереск» діє лише на розумну ціль.');}
          if(String(effect.automationKey||'')==='gravity-center-v1'){var oversizedGravityTarget=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}).find(function(target){var size=String(target&&(target.sizeCategory||target.creatureSize||target.sourceRef&&target.sourceRef.size)||'').toLowerCase();return /huge|gargant|gigantic|огромн|гигант|велетенськ/.test(size);});if(oversizedGravityTarget)throw roomError('«Центр Притяжения» не действует на существ крупнее Большого.','combat-target-invalid',null,'«Центр Тяжіння» не діє на істот, більших за Великих.');}
          if(String(effect.automationKey||'')==='hypnotic-pattern-v1'){targetIndexes=targetIndexes.filter(function(index){var target=combatEntryWithRoomStatuses(room,order[index]),keys=combatStatusKeys(target);return keys.indexOf('blind')<0&&keys.indexOf('illusion-immune')<0;});targetKeys=targetIndexes.map(function(index){return String(order[index].key||'');});if(!targetIndexes.length)throw roomError('Никто в области не видит гипнотический узор.','combat-target-invalid',null,'Ніхто в області не бачить гіпнотичний візерунок.');}
          if(String(effect.automationKey||'')==='remove-curse-v1'){var curseTarget=targetIndexes.length===1?combatEntryWithRoomStatuses(room,order[targetIndexes[0]]):null;if(!curseTarget||combatStatusKeys(curseTarget).indexOf('curse')<0)throw roomError('На цели нет обычного проклятия для снятия.','combat-target-invalid',null,'На цілі немає звичайного прокляття для зняття.');}
          if(String(effect.automationKey||'')==='life-transfer-v1'){var invalidLifeTarget=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}).find(function(target){var identity=[target&&target.kind,target&&target.name,target&&target.nameUk,target&&target.sourceRef&&target.sourceRef.type,target&&target.sourceRef&&target.sourceRef.name].join(' ').toLowerCase();return !target||!combatEntriesAreAllies(actor,target)||Number(target.hp==null?target.hpMax:target.hp)<=0||combatStatusKeys(target).indexOf('dead')>=0||/undead|нежит|скел|зомби|elemental|элементал|стихійн|construct|конструкт|голем/.test(identity);});if(invalidLifeTarget)throw roomError('«Передача Жизни» действует только на живого союзника, не являющегося нежитью, элементалем или конструктом.','combat-target-invalid',null,'«Передавання Життя» діє лише на живого союзника, який не є нежиттю, елементалем чи конструктом.');}
          if(['pseudo-life-v1','energy-protection-v1'].indexOf(String(effect.automationKey||''))>=0){var invalidProtectiveTarget=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}).find(function(target){return !target||!combatEntriesAreAllies(actor,target)||Number(target.hp==null?target.hpMax:target.hp)<=0||combatStatusKeys(target).indexOf('dead')>=0;});if(invalidProtectiveTarget)throw roomError('Защитное заклинание действует только на живого союзника.','combat-target-invalid',null,'Захисне закляття діє лише на живого союзника.');}
          if(String(effect.automationKey||'')==='raise-undead-v1'&&effect.summonRequirementsConfirmed!==true)throw roomError('Подтвердите подходящие останки и расходники для ритуала.','summon-requirements',null,'Підтвердьте придатні останки й витратні матеріали для ритуалу.');
          if(String(effect.automationKey||'')==='sweeping-strike-v1'){
            if(targetIndexes.length!==2||targetIndexes[0]===targetIndexes[1])throw roomError('Для «Размашистого удара» нужны ровно две разные цели. Применение не потрачено.','combat-target-invalid',null,'Для «Розмашистого удару» потрібні рівно дві різні цілі. Використання не витрачено.');
            var sweepingResolveWeapon=combatWeaponProfiles(actor).find(function(profile){return profile&&String(profile.id||'')===String(effect.weaponId||'')&&Number(profile.handsRequired)===2&&combatRangeCells(profile.range||'1 клетка')<=1;});
            if(!sweepingResolveWeapon)throw roomError('Для «Размашистого удара» нужно экипированное двуручное оружие ближнего боя. Применение не потрачено.','combat-weapon-invalid',null,'Для «Розмашистого удару» потрібна споряджена дворучна зброя ближнього бою. Використання не витрачено.');
            var sweepingResolveTargets=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}),sweepingDistances=sweepingResolveTargets.map(function(target){return combatEntryDistance(room,actor,target);}),sweepingAdjacency=combatEntryDistance(room,sweepingResolveTargets[0],sweepingResolveTargets[1]);
            if(sweepingResolveTargets.some(function(target,index){return !target||combatEntriesAreAllies(actor,target)||Number(target.hp==null?target.hpMax:target.hp)<=0||sweepingDistances[index]==null||sweepingDistances[index]>1;}))throw roomError('Обе цели «Размашистого удара» должны быть живыми врагами в соседних с героем клетках. Применение не потрачено.','combat-target-invalid',null,'Обидві цілі «Розмашистого удару» мають бути живими ворогами в сусідніх із героєм клітинках. Використання не витрачено.');
            if(sweepingAdjacency==null||sweepingAdjacency>1)throw roomError('Цели «Размашистого удара» должны стоять рядом друг с другом. Применение не потрачено.','combat-target-invalid',null,'Цілі «Розмашистого удару» мають стояти поруч одна з одною. Використання не витрачено.');
            effect.weaponId=String(sweepingResolveWeapon.id||'');effect.weaponName=String(sweepingResolveWeapon.name||'Двуручное оружие');effect.weaponMode='two-handed-melee';effect.attackStat=safeStat(sweepingResolveWeapon.stat,'str');effect.damageType=String(sweepingResolveWeapon.damageType||'physical');
            var stagedSweepingDamage=workflowStaged&&request.abilityResolution&&request.abilityResolution.workflow&&[].concat(request.abilityResolution.workflow.assignments||[]).find(function(assignment){return assignment&&assignment.stepKey==='damage';});effect.damageFormula=stagedSweepingDamage&&safeFormula(stagedSweepingDamage.formula)||safeFormula(overrides.damageFormula)||safeFormula(sweepingResolveWeapon.damageFormula)||'1d4';
            if(workflowStaged){var sweepingSharedAttack=(request.abilityResolution.workflow.assignments||[]).find(function(assignment){return assignment&&assignment.stepKey==='attack'&&assignment.status==='resolved';}),sweepingSharedDamage=(request.abilityResolution.workflow.assignments||[]).find(function(assignment){return assignment&&assignment.stepKey==='damage'&&assignment.status==='resolved';}),sweepingAttackResult=sweepingSharedAttack&&sweepingSharedAttack.result||{},sweepingDamageTotal=Math.max(0,Number(sweepingSharedDamage&&sweepingSharedDamage.result&&(sweepingSharedDamage.result.total==null?sweepingSharedDamage.result.rolledTotal:sweepingSharedDamage.result.total))||0),sweepingDamageRolls=[].concat(sweepingSharedDamage&&sweepingSharedDamage.result&&(sweepingSharedDamage.result.rolls||sweepingSharedDamage.result.baseRolls)||[]);if(!sweepingSharedAttack||!sweepingSharedDamage)throw roomError('Сначала выполните общий бросок атаки и общий бросок урона.','roll-required',null,'Спочатку виконайте спільний кидок атаки та спільний кидок шкоди.');targetIndexes.forEach(function(targetIndex){var target=order[targetIndex],targetMods=combatStatusModifiers(combatEntryWithRoomStatuses(room,target)),targetDc=Math.max(0,(Number(target.ac)||10)+targetMods.acMod),natural=Number(sweepingAttackResult.roll)||0,total=Number(sweepingAttackResult.total)||0,hit=natural===20||(natural!==1&&total>=targetDc),approved=approvedResults[String(target.key||'')]||{};approved.roll=natural;approved.rolls=[].concat(sweepingAttackResult.rolls||[natural]);approved.rollMode=String(sweepingAttackResult.rollMode||'normal');approved.modifier=Number(sweepingAttackResult.modifier)||0;approved.itemBonus=Number(sweepingAttackResult.itemBonus)||0;approved.total=total;approved.dc=targetDc;approved.success=hit;approved.rawDamage=hit?Math.ceil(sweepingDamageTotal/2):0;approved.damage=approved.rawDamage;approved.damageRolls=sweepingDamageRolls.slice();approved.statuses=[];approvedResults[String(target.key||'')]=approved;});}
          }
          if(String(effect.automationKey||'')==='storm-arrow-v1'){
            if(targetIndexes.length!==2||targetIndexes[0]===targetIndexes[1])throw roomError('Для «Стрелы-бури» нужны ровно две разные цели. Применение не потрачено.','combat-target-invalid',null,'Для «Стріли-бурі» потрібні рівно дві різні цілі. Використання не витрачено.');
            var stormResolveWeapon=combatWeaponProfiles(actor).find(function(profile){return profile&&String(profile.id||'')===String(effect.weaponId||'')&&combatWeaponIsRanged(profile);});
            if(!stormResolveWeapon)throw roomError('Для «Стрелы-бури» нужно экипированное дальнобойное оружие. Применение не потрачено.','combat-weapon-invalid',null,'Для «Стріли-бурі» потрібна споряджена далекобійна зброя. Використання не витрачено.');
            var stormResolveTargets=targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);}),stormResolveRange=Math.max(0,combatRangeCells(stormResolveWeapon.range||stormResolveWeapon.rangeCells||effect.rangeCells||'1 клетка')+combatLearningRangePenalty(actor,combat)),stormResolveDistances=stormResolveTargets.map(function(target){return combatEntryDistance(room,actor,target);}),stormResolveAdjacency=combatEntryDistance(room,stormResolveTargets[0],stormResolveTargets[1]);
            if(stormResolveTargets.some(function(target,index){return !target||combatEntriesAreAllies(actor,target)||Number(target.hp==null?target.hpMax:target.hp)<=0||stormResolveDistances[index]==null||stormResolveDistances[index]>stormResolveRange;}))throw roomError('Обе цели «Стрелы-бури» должны быть живыми врагами в дальности выбранного лука. Применение не потрачено.','combat-target-invalid',null,'Обидві цілі «Стріли-бурі» мають бути живими ворогами в дальності обраного лука. Використання не витрачено.');
            if(stormResolveAdjacency==null||stormResolveAdjacency>1)throw roomError('Цели «Стрелы-бури» должны стоять рядом друг с другом. Применение не потрачено.','combat-target-invalid',null,'Цілі «Стріли-бурі» мають стояти поруч одна з одною. Використання не витрачено.');
            effect.weaponId=String(stormResolveWeapon.id||'');effect.weaponName=String(stormResolveWeapon.name||'Дальнобойное оружие');effect.weaponNameUk=String(stormResolveWeapon.nameUk||stormResolveWeapon.name||'Далекобійна зброя');effect.weaponMode='ranged';effect.attackStat=safeStat(stormResolveWeapon.stat,'dex');effect.damageType=String(stormResolveWeapon.damageType||'pierce');effect.rangeCells=stormResolveRange;effect.attackRollMode='disadvantage';effect.damageRollMode='disadvantage';effect.lockRemainingTurn=true;
            var stagedStormDamage=workflowStaged&&request.abilityResolution&&request.abilityResolution.workflow&&[].concat(request.abilityResolution.workflow.assignments||[]).find(function(assignment){return assignment&&assignment.stepKey==='damage';});effect.damageFormula=stagedStormDamage&&safeFormula(stagedStormDamage.formula)||safeFormula(overrides.damageFormula)||safeFormula(stormResolveWeapon.damageFormula)||'1d6';
            if(workflowStaged){var stormSharedAttack=(request.abilityResolution.workflow.assignments||[]).find(function(assignment){return assignment&&assignment.stepKey==='attack'&&assignment.status==='resolved';}),stormSharedDamage=(request.abilityResolution.workflow.assignments||[]).find(function(assignment){return assignment&&assignment.stepKey==='damage'&&assignment.status==='resolved';}),stormAttackResult=stormSharedAttack&&stormSharedAttack.result||{},stormDamageResult=stormSharedDamage&&stormSharedDamage.result||{},stormDamageTotal=Math.max(0,Number(stormDamageResult.total==null?stormDamageResult.rolledTotal:stormDamageResult.total)||0),stormDamageRolls=[].concat(stormDamageResult.rolls||stormDamageResult.baseRolls||[]),stormDiscardedDamageRolls=[].concat(stormDamageResult.discardedRolls||[]);if(!stormSharedAttack||!stormSharedDamage)throw roomError('Сначала выполните общую атаку с помехой и общий бросок урона с помехой.','roll-required',null,'Спочатку виконайте спільну атаку з перешкодою та спільний кидок шкоди з перешкодою.');targetIndexes.forEach(function(targetIndex){var target=order[targetIndex],targetMods=combatStatusModifiers(combatEntryWithRoomStatuses(room,target)),targetDc=Math.max(0,(Number(target.ac)||10)+targetMods.acMod),natural=Number(stormAttackResult.roll)||0,total=Number(stormAttackResult.total)||0,hit=natural===20||(natural!==1&&total>=targetDc),approved=approvedResults[String(target.key||'')]||{};approved.roll=natural;approved.rolls=[].concat(stormAttackResult.rolls||[natural]);approved.rollMode=String(stormAttackResult.rollMode||'disadvantage');approved.modifier=Number(stormAttackResult.modifier)||0;approved.itemBonus=Number(stormAttackResult.itemBonus)||0;approved.total=total;approved.dc=targetDc;approved.success=hit;approved.rawDamage=hit?stormDamageTotal:0;approved.damage=approved.rawDamage;approved.damageRolls=stormDamageRolls.slice();approved.statuses=[];approvedResults[String(target.key||'')]=approved;});}
          }
          var abilityStatusBlock=stagedAutomation?'':(combatAbilityZoneBlock(room,combat,actor,effect)||combatAbilityStatusBlock(actor,effect,targetIndexes.map(function(index){return combatEntryWithRoomStatuses(room,order[index]);})));
          if(abilityStatusBlock)throw roomError(abilityStatusBlock,'combat-status-blocked');
          var resourceKey=String(effect.resourceKey||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100),resourceMax=masterControlled?0:Math.max(0,Math.min(99,Number(effect.resourceMax)||0)),resourceDelta=effect.effectKind==='summon'?Math.max(1,Math.min(3,Number(effect.summonChargeCost)||1)):1,battleStartedAt=Number(combat.battleStartedAt||combat.startedAt||0),currentBattleScopeKey=battleStartedAt>0?'battle-'+battleStartedAt:'',battleScopeKey=effect.resourceScopeKind==='battle'?currentBattleScopeKey:'',resourceBattleMax=masterControlled?0:Math.max(0,Math.min(99,Number(effect.maxUsesPerBattle)||0)),resourceStamp=now(),twoDayResource=effect.resourceScopeKind==='two-days',resourceMutation=resourceKey&&resourceMax?applyAbilityUsageDomainOperation(member.character&&member.character.abilityUsage,resourceKey,{delta:resourceDelta,max:resourceMax,minimumUsed:effect.resourceUsed,preserveExistingMax:false,scopeKey:battleScopeKey,scopeKind:effect.resourceScopeKind,resetWhenScopeChanges:effect.resourceScopeKind==='battle'&&!!battleScopeKey,battleScopeKey:currentBattleScopeKey,battleMax:resourceBattleMax,battleDelta:resourceBattleMax?resourceDelta:0,resetWhenAvailableAtPassed:twoDayResource,at:resourceStamp,availableAt:twoDayResource?resourceStamp+Math.max(1,Number(effect.cooldownMs)||172800000):null}):null;if(resourceMax&&(resourceKey?(!resourceMutation||resourceMutation.used-resourceMutation.previousUsed<resourceDelta):Math.max(0,Number(effect.resourceUsed)||0)+resourceDelta>resourceMax))throw roomError('Для этого розыгрыша не хватает зарядов способности.','ability-exhausted',null,'Для цього розіграшу бракує зарядів здібності.');if(resourceBattleMax&&(!resourceMutation||resourceMutation.battleUsed-resourceMutation.previousBattleUsed<resourceDelta))throw roomError('В этом бою заклинание уже применялось. Дождитесь следующего боя.','ability-battle-limit',null,'У цьому бою закляття вже застосовувалося. Дочекайтеся наступного бою.');
          var appliedItemIds={},itemUsageCursor=resourceMutation?resourceMutation.usage:(member&&member.character&&member.character.abilityUsage||{}),itemMutations=[];if(workflowStaged){[].concat(request.abilityResolution&&request.abilityResolution.workflow&&request.abilityResolution.workflow.assignments||[]).forEach(function(assignment){[].concat(assignment&&assignment.result&&assignment.result.itemModifiers||[]).forEach(function(item){if(item&&item.id)appliedItemIds[String(item.id)]=true;});});[].concat(workflowApproval&&workflowApproval.itemLedger||[]).filter(function(item){return item&&item.selected===true&&appliedItemIds[String(item.id)]&&item.frequency!=='passive'&&Number(item.charges)>0&&item.resourceKey;}).forEach(function(item){var itemMutation=applyAbilityUsageDomainOperation(itemUsageCursor,item.resourceKey,{delta:1,max:item.charges,preserveExistingMax:false,scopeKey:item.scopeKey||combatBattleScopeKey(combat),scopeKind:item.frequency,resetWhenScopeChanges:item.frequency==='combat',updatedAt:resourceStamp,updatedBy:user.uid});if(!itemMutation||itemMutation.used-itemMutation.previousUsed<1)throw roomError('Выбранный эффект предмета уже использован в этом бою.','item-effect-exhausted',null,'Обраний ефект предмета вже використано в цьому бою.');itemUsageCursor=itemMutation.usage;itemMutations.push(itemMutation);});}
          var cost=['long','short','reaction','free'].indexOf(effect.actionCost)>=0?effect.actionCost:'long',turnIndex=Math.max(0,Math.min(order.length-1,Number(combat.turnIndex)||0));
          if((cost==='long'||cost==='short')&&actorIndex!==turnIndex)throw roomError('Долгие и короткие способности применяются только в свой ход.','combat-not-turn');
          var economy=Object.assign({long:1,short:1,reaction:1},actor.economy||{}),restrictions=combatRestrictions(actor);
          if(cost!=='free'&&restrictions.blocked[cost])throw roomError(restrictions.reasons[0]||'Текущее состояние запрещает способность.','combat-status-blocked');
          if(cost!=='free'&&Number(economy[cost]||0)<1)throw roomError('Нужное действие уже израсходовано.','combat-action-spent');
          if(effect.lockRemainingTurn===true){var untouchedMovement=actor.economy&&actor.economy.movementMax!=null?Math.max(0,Number(economy.movementMax)||0):Math.max(0,Number(economy.movement)||0);if(Number(economy.short||0)<1||Number(economy.movement||0)<untouchedMovement)throw roomError('Эта способность требует нетронутого хода: до применения нельзя двигаться или тратить другое действие.','combat-action-spent',null,'Ця здібність потребує недоторканого ходу: до застосування не можна рухатися чи витрачати іншу дію.');}
          var castStamp=resourceStamp,effectSource='ability-'+abilityOwnerKey+'-'+castStamp,concentrationTouched=[];
          if(effect.concentration&&actor.concentration&&actor.concentration.sourceId){var previousSource=String(actor.concentration.sourceId);order=order.map(function(entry,index){entry=Object.assign({},entry);var beforeEffects=Array.isArray(entry.statusEffects)?entry.statusEffects:[],removed=beforeEffects.filter(function(item){return item&&String(item.sourceId||'')===previousSource;});if(!removed.length)return entry;entry.statusEffects=beforeEffects.filter(function(item){return !item||String(item.sourceId||'')!==previousSource;});var activeKeys=entry.statusEffects.map(function(item){return item&&(item.statusKey||item.key)||'';});entry.statuses=combatStatusKeys(entry).filter(function(key){return !removed.some(function(item){return (item.statusKey||item.key)===key;})||activeKeys.indexOf(key)>=0;});concentrationTouched.push(index);return entry;});actor=Object.assign({},order[actorIndex]);}
          var range=Math.max(0,Number(effect.rangeCells)||0),rangeEntries=(effect.areaMode==='circle'||effect.areaMode==='square')?[areaAnchorEntry]:(effect.areaMode==='manual'?targetIndexes.map(function(index){return order[index];}):[]);if((effect.areaMode==='line'||effect.areaMode==='cone')&&range&&effect.areaRadius>range)throw roomError('Длина области '+effect.areaRadius+' кл. превышает дальность способности '+range+' кл.','combat-target-range');rangeEntries.forEach(function(targetEntry){var distance=combatEntryDistance(room,actor,targetEntry);if(range&&distance!=null&&distance>range)throw roomError((effect.areaMode!=='manual'?'Точка области':(targetEntry.name||'Цель'))+' слишком далеко: '+distance+' кл., дальность способности '+range+' кл.','combat-target-range');});
          if(String(effect.automationKey||'')==='misty-transition-v1'){var teleportTarget=request.target&&request.target.x!=null&&request.target.y!=null?{scenePoint:{x:Number(request.target.x),y:Number(request.target.y)}}:null,teleportDistance=teleportTarget?combatEntryDistance(room,actor,teleportTarget):null;if(!teleportTarget||teleportDistance==null)throw roomError('Точка телепортации не найдена на карте.','combat-area-anchor',null,'Точку телепортації не знайдено на мапі.');if(effect.teleportCells&&teleportDistance>effect.teleportCells)throw roomError('Точка телепортации слишком далеко: '+teleportDistance+' кл., дальность '+effect.teleportCells+' кл.','combat-target-range',null,'Точка телепортації надто далеко: '+teleportDistance+' кл., дальність '+effect.teleportCells+' кл.');}
          var mode=effect.resolutionMode,results=[],damageType=String(effect.damageType||''),actorModifiers=combatStatusModifiers(actor),directSweeping=String(effect.automationKey||'')==='sweeping-strike-v1'&&!Object.keys(approvedResults).length,directSweepingAttack=null,directSweepingDamage=null,directStorm=String(effect.automationKey||'')==='storm-arrow-v1'&&!Object.keys(approvedResults).length,directStormAttack=null,directStormDamage=null,consumedAbilityLearningAttackEffects=[],sharedAreaDamage=effect.areaMode!=='manual'&&effect.damageFormula&&!Object.keys(approvedResults).length?rollFormula(effect.damageFormula,false):null,sharedSuccessDamage=effect.successDamageFormula&&!Object.keys(approvedResults).length?rollFormula(effect.successDamageFormula,false):null,sharedFailDamage=effect.failDamageFormula&&!Object.keys(approvedResults).length?rollFormula(effect.failDamageFormula,false):null,sourceDamageRoll=workflowApproval&&workflowApproval.sourceDamage?workflowApproval.sourceDamage:(effect.sourceDamageFormula?rollFormula(effect.sourceDamageFormula,false):null),sourceBeforeHp=Math.max(0,Number(actor.hp==null?actor.hpMax:actor.hp)||0),sourceRawDamage=sourceDamageRoll?Math.max(0,Number(sourceDamageRoll.total)||0)+(workflowApproval?0:combatStat(actor,effect.sourceDamageStat||'int')):0,sourceDamage=sourceDamageRoll?Math.min(sourceBeforeHp,sourceRawDamage):0,martyr=!!(sourceDamageRoll&&sourceBeforeHp<=Math.max(0,Number(effect.martyrHpThreshold)||0)),severeConcentrationSources=[];
          if(directSweeping){var sweepingContexts=targetIndexes.map(function(index){var target=combatEntryWithRoomStatuses(room,order[index]),distance=combatEntryDistance(room,actor,target),context=combatAttackStatusContext(room,actor,target,distance);if(context.blocked)throw roomError(context.reasons[0],'combat-status-blocked');return context;}),sweepingPenalty=combatLearningAttackPenalty(actor),sweepingRollMode=combatRollMode('normal',sweepingContexts.some(function(context){return context.hasAdvantage;}),actorModifiers.hasDisadvantage||sweepingContexts.some(function(context){return context.hasDisadvantage;})||combatStatusLevel(actor,'exhausted')>=3),sweepingFirst=rollDie(20),sweepingSecond=sweepingRollMode==='normal'?null:rollDie(20),sweepingNatural=sweepingSecond==null?sweepingFirst:(sweepingRollMode==='advantage'?Math.max(sweepingFirst,sweepingSecond):Math.min(sweepingFirst,sweepingSecond)),sweepingModifier=combatStat(actor,effect.attackStat||'str')+actorModifiers.attackMod+sweepingPenalty;directSweepingAttack={roll:sweepingNatural,rolls:sweepingSecond==null?[sweepingFirst]:[sweepingFirst,sweepingSecond],rollMode:sweepingRollMode,modifier:sweepingModifier,total:sweepingNatural+sweepingModifier,critical:sweepingNatural===20,learningAttackPenalty:sweepingPenalty};directSweepingDamage=rollFormula(effect.damageFormula||'1d4',directSweepingAttack.critical);directSweepingDamage.total=Math.max(0,Number(directSweepingDamage.total)||0)+combatStat(actor,effect.attackStat||'str')+actorModifiers.damageMod;consumedAbilityLearningAttackEffects=combatConsumeLearningAttackPenalty(actor);order[actorIndex]=actor;}
          if(directStorm){var stormContexts=targetIndexes.map(function(index){var target=combatEntryWithRoomStatuses(room,order[index]),distance=combatEntryDistance(room,actor,target),context=combatAttackStatusContext(room,actor,target,distance);if(context.blocked)throw roomError(context.reasons[0],'combat-status-blocked');return context;}),stormPenalty=combatLearningAttackPenalty(actor),stormRollMode=combatRollMode('disadvantage',stormContexts.some(function(context){return context.hasAdvantage;}),actorModifiers.hasDisadvantage||stormContexts.some(function(context){return context.hasDisadvantage;})||combatStatusLevel(actor,'exhausted')>=3),stormFirst=rollDie(20),stormSecond=stormRollMode==='normal'?null:rollDie(20),stormNatural=stormSecond==null?stormFirst:(stormRollMode==='advantage'?Math.max(stormFirst,stormSecond):Math.min(stormFirst,stormSecond)),stormModifier=combatStat(actor,effect.attackStat||'dex')+actorModifiers.attackMod+stormPenalty;directStormAttack={roll:stormNatural,rolls:stormSecond==null?[stormFirst]:[stormFirst,stormSecond],rollMode:stormRollMode,modifier:stormModifier,total:stormNatural+stormModifier,critical:stormNatural===20,learningAttackPenalty:stormPenalty};directStormDamage=rollFormulaWithMode(effect.damageFormula||'1d6',directStormAttack.critical,'disadvantage');directStormDamage.total=Math.max(0,Number(directStormDamage.total)||0)+combatStat(actor,effect.attackStat||'dex')+actorModifiers.damageMod;consumedAbilityLearningAttackEffects=combatConsumeLearningAttackPenalty(actor);order[actorIndex]=actor;}
          targetIndexes.forEach(function(targetIndex){
            var target=concentrationTouched.indexOf(targetIndex)>=0?Object.assign({},order[targetIndex]):combatEntryWithRoomStatuses(room,Object.assign({},order[targetIndex])),beforeStatuses=combatStatusKeys(target),beforeStatusEffects=(Array.isArray(target.statusEffects)?target.statusEffects:[]).map(function(item){return item&&typeof item==='object'?Object.assign({},item):item;}),approved=approvedResults[String(order[targetIndex].key||'')]||null,natural=null,rolls=[],modifier=0,total=null,success=true,dc=null,rollMode='normal',targetModifiers=combatStatusModifiers(target);
            if(directSweeping){natural=directSweepingAttack.roll;rolls=directSweepingAttack.rolls.slice();rollMode=directSweepingAttack.rollMode;modifier=directSweepingAttack.modifier;total=directSweepingAttack.total;dc=Math.max(0,(Number(target.ac)||10)+targetModifiers.acMod);success=natural===20||(natural!==1&&total>=dc);}
            else if(directStorm){natural=directStormAttack.roll;rolls=directStormAttack.rolls.slice();rollMode=directStormAttack.rollMode;modifier=directStormAttack.modifier;total=directStormAttack.total;dc=Math.max(0,(Number(target.ac)||10)+targetModifiers.acMod);success=natural===20||(natural!==1&&total>=dc);}
            else if(mode==='attack'&&!approved){
              modifier=combatStat(actor,effect.attackStat)+actorModifiers.attackMod;
              var abilityDistance=combatEntryDistance(room,actor,target),abilityAttackStatus=combatAttackStatusContext(room,actor,target,abilityDistance);
              if(abilityAttackStatus.blocked)throw roomError(abilityAttackStatus.reasons[0],'combat-status-blocked');
              rollMode=combatRollMode('normal',abilityAttackStatus.hasAdvantage,actorModifiers.hasDisadvantage||abilityAttackStatus.hasDisadvantage||combatStatusLevel(actor,'exhausted')>=3);
              var attackFirst=rollDie(20),attackSecond=rollMode==='normal'?null:rollDie(20);
              natural=attackSecond==null?attackFirst:(rollMode==='advantage'?Math.max(attackFirst,attackSecond):Math.min(attackFirst,attackSecond));rolls=attackSecond==null?[attackFirst]:[attackFirst,attackSecond];
              total=natural+modifier;dc=Math.max(0,(Number(target.ac)||10)+targetModifiers.acMod);success=natural===20||(natural!==1&&total>=dc);
            }
            if(mode==='save'){
              var saveStatUsed=effect.saveStat;if(effect.saveStatMode==='best'&&effect.saveStatOptions.length)saveStatUsed=effect.saveStatOptions.reduce(function(best,key){return combatStat(target,key)>combatStat(target,best)?key:best;},effect.saveStatOptions[0]);modifier=combatStat(target,saveStatUsed);
              var armorIdentity=[target.armorMaterial,target.armorType,target.equipmentText].concat(target.armor||[],target.equipment||[]).map(function(value){return value&&typeof value==='object'?(value.material||value.type||value.name||value.label):value;}).join(' ').toLowerCase(),metalArmor=effect.metalArmorDisadvantage&&(target.heavyArmor===true||/metal|steel|iron|plate|chain|металл|сталь|желез|лат|кольч|метал|заліз|панцир/.test(armorIdentity));
              rollMode=combatRollMode(metalArmor?'disadvantage':effect.saveRollMode,false,targetModifiers.hasDisadvantage||targetModifiers.saveDisadvantage||(saveStatUsed==='dex'&&targetModifiers.dexSaveDisadvantage)||combatStatusLevel(target,'exhausted')>=3);
              var saveFirst=rollDie(20),saveSecond=rollMode==='normal'?null:rollDie(20);
              natural=saveSecond==null?saveFirst:(rollMode==='advantage'?Math.max(saveFirst,saveSecond):Math.min(saveFirst,saveSecond));rolls=saveSecond==null?[saveFirst]:[saveFirst,saveSecond];
              dc=effect.saveDC==null?10+combatStat(actor,effect.attackStat):Math.max(1,Number(effect.saveDC)||10);total=natural+modifier;success=natural===20||(natural!==1&&total>=dc);
            }
            var chosenSaveDamage=mode==='save'?(success?sharedSuccessDamage:sharedFailDamage):null,damageRoll=directSweeping?{total:directSweepingDamage.total,formula:directSweepingDamage.formula,rolls:(directSweepingDamage.rolls||[]).slice()}:directStorm?{total:directStormDamage.total,formula:directStormDamage.formula,rolls:(directStormDamage.rolls||[]).slice()}:chosenSaveDamage&&!approved?{total:chosenSaveDamage.total,formula:chosenSaveDamage.formula,rolls:(chosenSaveDamage.rolls||[]).slice()}:sharedAreaDamage&&!approved?{total:sharedAreaDamage.total,formula:sharedAreaDamage.formula,rolls:(sharedAreaDamage.rolls||[]).slice()}:effect.damageFormula&&!approved?rollFormula(effect.damageFormula,natural===20&&mode==='attack'):{total:0,formula:effect.damageFormula||'',rolls:[]},healRoll=effect.healFormula?rollFormula(effect.healFormula,false):{total:0,formula:''},tempHpRoll=effect.tempHpFormula?rollFormula(effect.tempHpFormula,false):{total:0,formula:'',rolls:[]},damage=directSweeping?(success?Math.ceil(Math.max(0,Number(directSweepingDamage.total)||0)/2):0):directStorm?(success?Math.max(0,Number(directStormDamage.total)||0):0):Math.max(0,(Number(damageRoll.total)||0)+((effect.damageFormula||effect.successDamageFormula||effect.failDamageFormula)?actorModifiers.damageMod:0));if(mode==='attack'&&!success)damage=0;if(mode==='save'&&success&&!effect.successDamageFormula)damage=effect.halfOnSave?Math.floor(damage/2):0;
            if(Object.keys(approvedResults).length){if(!approved)throw roomError('Утверждённый результат цели устарел. Откройте расчёт снова.','combat-ability-preview-invalid');natural=approved.roll;rolls=approved.rolls;rollMode=approved.rollMode;modifier=approved.modifier;total=approved.total;dc=approved.dc;success=approved.success;damage=approved.rawDamage;damageRoll.rolls=approved.damageRolls;damageRoll.total=approved.damageRolls.reduce(function(sum,value){return sum+value;},0);}
            var statusDamageTraits=combatStatusDamageTraits(target,damageType),immune=combatHasDamageTrait(target.immunities,damageType),resisted=combatHasDamageTrait(target.resistances,damageType)||statusDamageTraits.resisted,vulnerable=combatHasDamageTrait(target.vulnerabilities,damageType)||statusDamageTraits.vulnerable;if(immune)damage=0;else if(resisted&&!vulnerable)damage=Math.floor(damage/2);else if(vulnerable&&!resisted)damage*=2;
            var directConditionalSave=null,directStatusDuration=0,directStatusDurationRolls=[];
            if(!approved&&success&&effect.conditionalStatusSaveStep){
              var conditionalStat=['str','dex','int','cha','per','con'].indexOf(effect.saveStat)>=0?effect.saveStat:'con',conditionalMode=combatRollMode(effect.saveRollMode,false,targetModifiers.hasDisadvantage||targetModifiers.saveDisadvantage||(conditionalStat==='dex'&&targetModifiers.dexSaveDisadvantage)||combatStatusLevel(target,'exhausted')>=3),conditionalFirst=rollDie(20),conditionalSecond=conditionalMode==='normal'?null:rollDie(20),conditionalNatural=conditionalSecond==null?conditionalFirst:(conditionalMode==='advantage'?Math.max(conditionalFirst,conditionalSecond):Math.min(conditionalFirst,conditionalSecond)),conditionalModifier=combatStat(target,conditionalStat),conditionalDC=Math.max(1,Number(effect.saveDC)||10),conditionalTotal=conditionalNatural+conditionalModifier,conditionalSuccess=conditionalNatural===20||(conditionalNatural!==1&&conditionalTotal>=conditionalDC);
              directConditionalSave={stat:conditionalStat,roll:conditionalNatural,rolls:conditionalSecond==null?[conditionalFirst]:[conditionalFirst,conditionalSecond],rollMode:conditionalMode,modifier:conditionalModifier,total:conditionalTotal,dc:conditionalDC,success:conditionalSuccess};
              if(!conditionalSuccess&&effect.statusDurationRollMode==='d6-half-up'){var durationDie=rollDie(6);directStatusDurationRolls=[durationDie];directStatusDuration=Math.max(1,Math.ceil(durationDie/2));}
            }
            var lifeSelf=!!(sourceDamageRoll&&targetIndex===actorIndex),lifeMultiplier=martyr?Math.max(0,Number(effect.martyrHealMultiplier)||3):(lifeSelf?Math.max(0,Number(effect.selfHealMultiplier)||1):Math.max(0,Number(effect.healMultiplier)||2)),heal=sourceDamageRoll?sourceDamage*lifeMultiplier:approved?approved.heal:Math.max(0,Number(healRoll.total)||0),requestedTempHp=Math.max(0,approved?approved.tempHp:(Number(effect.tempHpFixed)||Number(tempHpRoll.total)||0)),tempHpLimit=Math.max(0,Math.floor(combatEffectiveHpMax(target)*.5)),cappedTempHp=requestedTempHp?Math.min(tempHpLimit||requestedTempHp,requestedTempHp):0,setTempHp=requestedTempHp?Math.max(Math.max(0,Number(target.tempHp)||0),cappedTempHp):null,vitalsState=Object.assign({},target,{hpMax:combatEffectiveHpMax(target)});if(lifeSelf)vitalsState.hp=Math.max(0,Number(vitalsState.hp==null?vitalsState.hpMax:vitalsState.hp)-sourceDamage);var vitalsOperation={damage:damage,heal:heal};if(setTempHp!=null)vitalsOperation.setTempHp=setTempHp;var vitalsResult=applyVitalsDomainOperation(vitalsState,vitalsOperation),absorbed=vitalsResult.absorbed,after=vitalsResult.hp;target.hp=after;target.tempHp=vitalsResult.tempHp;
            var brokenSpellStatuses=damage>0?(Array.isArray(target.statusEffects)?target.statusEffects:[]).filter(function(activeEffect){return activeEffect&&activeEffect.breakOnDamage===true;}).map(normalizeCombatStatusKey).filter(Boolean):[];if(brokenSpellStatuses.length){target.statusEffects=(Array.isArray(target.statusEffects)?target.statusEffects:[]).filter(function(activeEffect){return !activeEffect||activeEffect.breakOnDamage!==true;});var remainingSpellStatusKeys=target.statusEffects.map(normalizeCombatStatusKey);target.statuses=combatStatusKeys(target).filter(function(key){return brokenSpellStatuses.indexOf(key)<0||remainingSpellStatusKeys.indexOf(key)>=0;});}
            var removedStatuses=[];if(effect.removeStatus){var removeResult=applyStatusDomainOperation(target,{statusKey:effect.removeStatus,enable:false});if(removeResult.changed){removedStatuses.push(effect.removeStatus);target.statuses=removeResult.statuses;target.statusEffects=removeResult.statusEffects;}}
            var targetStatuses=approved?approved.statuses:effect.statuses,conditionalStatusAllowed=effect.conditionalStatusSaveStep?(approved?approved.conditionalSave&&approved.conditionalSave.success===false:directConditionalSave&&directConditionalSave.success===false):(mode==='save'?!success:success),applyStatuses=!!conditionalStatusAllowed&&!(effect.statusBlockedByDamageImmunity&&immune),statusDuration=approved&&approved.statusDuration?Math.max(1,Number(approved.statusDuration)||1):directStatusDuration||Math.max(0,Number(effect.durationRounds)||0),penaltyRoll=approved&&approved.attackPenalty?{total:approved.attackPenalty,rolls:approved.penaltyRolls||[]}:applyStatuses&&effect.penaltyFormula?rollFormula(effect.penaltyFormula,false):null;if(applyStatuses&&targetStatuses.length){targetStatuses.forEach(function(key){var statusOptions={duration:statusDuration||null,remaining:statusDuration||null,sourceId:effectSource,sourceActorKey:actor.key,concentration:effect.concentration};if(key==='energy-ward'){target.statuses=combatStatusKeys(target).filter(function(activeKey){return activeKey!=='energy-ward';});target.statusEffects=(Array.isArray(target.statusEffects)?target.statusEffects:[]).filter(function(activeEffect){return normalizeCombatStatusKey(activeEffect)!=='energy-ward';});statusOptions.label='Защита от энергии · '+(effect.energyLabel||effect.energyResistance);statusOptions.labelUk='Захист від енергії · '+(effect.energyLabelUk||effect.energyResistance);statusOptions.icon='✴';statusOptions.color='#78a9d4';statusOptions.resistanceType=effect.energyResistance;}if(key==='psychic-screech'){statusOptions.label='Сбитая мысль · −'+Math.max(1,Number(penaltyRoll&&penaltyRoll.total)||1);statusOptions.labelUk='Збита думка · −'+Math.max(1,Number(penaltyRoll&&penaltyRoll.total)||1);statusOptions.icon='🧠';statusOptions.color='#a978d4';statusOptions.attackMod=-Math.max(1,Number(penaltyRoll&&penaltyRoll.total)||1);statusOptions.consumeOnAttack=true;}if(key==='hypnotic-trance'){statusOptions.label='Гипнотический транс';statusOptions.labelUk='Гіпнотичний транс';statusOptions.icon='🌀';statusOptions.color='#bd83dc';statusOptions.cantAct=true;statusOptions.cantMove=true;statusOptions.cantReact=true;statusOptions.grantMeleeAdvantageToAttackers=true;statusOptions.breakOnDamage=true;}if(key==='reaction-lock'){statusOptions.label='Без реакций · электрический шок';statusOptions.labelUk='Без реакцій · електричний шок';statusOptions.icon='ϟ';statusOptions.color='#70bce8';statusOptions.cantAct=false;statusOptions.cantMove=false;statusOptions.cantReact=true;}var statusEffect=combatStatusEffectForKey(key,statusOptions);var statusResult=applyStatusDomainOperation(target,{statusKey:key,enable:true,effect:statusEffect});target.statuses=statusResult.statuses;target.statusEffects=statusResult.statusEffects;});target=combatReconcileStatusHpMax(target);after=target.hp;}
            var secondarySave=approved&&approved.secondarySave?Object.assign({},approved.secondarySave):null;if(!secondarySave&&mode==='save'&&!success&&effect.severeFailureMargin&&dc-total>=effect.severeFailureMargin){var secondaryRoll=rollDie(20),secondaryModifier=combatStat(target,effect.secondarySaveStat||'con'),secondaryDC=Math.max(1,Number(effect.secondarySaveDC)||10),secondaryTotal=secondaryRoll+secondaryModifier,secondarySuccess=secondaryRoll===20||(secondaryRoll!==1&&secondaryTotal>=secondaryDC),shockConsequence='';if(!secondarySuccess){if(target.concentration&&target.concentration.sourceId){severeConcentrationSources.push(String(target.concentration.sourceId));target.concentration=null;shockConsequence='concentration-lost';}else shockConsequence='drop-item';}secondarySave={stat:effect.secondarySaveStat||'con',roll:secondaryRoll,modifier:secondaryModifier,total:secondaryTotal,dc:secondaryDC,success:secondarySuccess,consequence:shockConsequence};}else if(secondarySave&&!secondarySave.success){var selectedShockConsequence=String(approved&&approved.secondaryConsequence||''),canLoseConcentration=!!(target.concentration&&target.concentration.sourceId);if(selectedShockConsequence==='lose-concentration'&&canLoseConcentration){severeConcentrationSources.push(String(target.concentration.sourceId));target.concentration=null;secondarySave.consequence='concentration-lost';}else secondarySave.consequence='drop-item';}
            syncCombatZeroHp(target,lifeSelf?sourceBeforeHp:vitalsResult.beforeHp,actor.key,castStamp);var beforeHp=lifeSelf?sourceBeforeHp:vitalsResult.beforeHp,beforeTempHp=vitalsResult.beforeTempHp;order[targetIndex]=target;results.push({key:target.key,name:target.name||'Цель',nameUk:target.nameUk||target.name||'Ціль',roll:natural,rolls:rolls,rollMode:rollMode,modifier:modifier,total:total,dc:dc,success:success,saveStatUsed:saveStatUsed||effect.saveStat||'',damage:damage,damageRolls:damageRoll.rolls||[],heal:heal,tempHpGain:Math.max(0,target.tempHp-beforeTempHp),tempHpRolls:tempHpRoll.rolls||[],absorbed:absorbed,immune:immune,resisted:resisted,vulnerable:vulnerable,energyResisted:statusDamageTraits.resisted,beforeHp:beforeHp,beforeTempHp:beforeTempHp,beforeStatuses:beforeStatuses,beforeStatusEffects:beforeStatusEffects,hp:after,tempHp:target.tempHp,statuses:applyStatuses?targetStatuses:[],statusDuration:applyStatuses?statusDuration:0,statusDurationRolls:approved?[]:directStatusDurationRolls,conditionalSave:approved&&approved.conditionalSave||directConditionalSave,attackPenalty:Math.max(0,Number(penaltyRoll&&penaltyRoll.total)||0),penaltyRolls:penaltyRoll&&penaltyRoll.rolls||[],removedStatuses:removedStatuses,brokenStatuses:brokenSpellStatuses,secondarySave:secondarySave});
          });
          if(severeConcentrationSources.length){order=order.map(function(entry,index){entry=Object.assign({},entry);var beforeEffects=Array.isArray(entry.statusEffects)?entry.statusEffects:[],removed=beforeEffects.filter(function(item){return item&&severeConcentrationSources.indexOf(String(item.sourceId||''))>=0;});if(!removed.length)return entry;entry.statusEffects=beforeEffects.filter(function(item){return !item||severeConcentrationSources.indexOf(String(item.sourceId||''))<0;});var remainingKeys=entry.statusEffects.map(normalizeCombatStatusKey);entry.statuses=combatStatusKeys(entry).filter(function(key){return !removed.some(function(item){return normalizeCombatStatusKey(item)===key;})||remainingKeys.indexOf(key)>=0;});if(concentrationTouched.indexOf(index)<0)concentrationTouched.push(index);return entry;});}
          if(sourceDamageRoll&&targetIndexes.indexOf(actorIndex)<0){var sourceVitalsBefore=Object.assign({},order[actorIndex]),sourceAfterHp=Math.max(0,sourceBeforeHp-sourceDamage);order[actorIndex]=Object.assign({},sourceVitalsBefore,{hp:sourceAfterHp});syncCombatZeroHp(order[actorIndex],sourceBeforeHp,actor.key,castStamp);actor=Object.assign({},order[actorIndex]);}
          sanitizeAbilityStatusKeys(effect.casterStatuses,4).forEach(function(key){var casterTarget=Object.assign({},order[actorIndex]),statusOptions={duration:key==='electric-spell-lock'?2:Math.max(1,Number(effect.durationRounds)||1),remaining:key==='electric-spell-lock'?2:Math.max(1,Number(effect.durationRounds)||1),sourceId:effectSource,sourceActorKey:actor.key};if(key==='electric-spell-lock'){statusOptions.label='Электрический канал перегружен';statusOptions.labelUk='Електричний канал перевантажено';statusOptions.icon='⚡';statusOptions.color='#77bff2';statusOptions.blocksDamageType='elec';}var casterStatus=combatStatusEffectForKey(key,statusOptions),casterResult=applyStatusDomainOperation(casterTarget,{statusKey:key,enable:true,effect:casterStatus});casterTarget.statuses=casterResult.statuses;casterTarget.statusEffects=casterResult.statusEffects;order[actorIndex]=casterTarget;actor=Object.assign({},casterTarget);if(concentrationTouched.indexOf(actorIndex)<0)concentrationTouched.push(actorIndex);});
          var abilityPullMovements=[],pullWidth=Math.max(1,Number(room.scene&&room.scene.boardWidth)||32),pullHeight=Math.max(1,Number(room.scene&&room.scene.boardHeight)||20);
          if(String(effect.automationKey||'')==='misty-transition-v1'){
            targetIndexes.forEach(function(targetIndex,listIndex){if(targetIndex===actorIndex)return;var target=order[targetIndex],smokeEffect=combatStatusEffectForKey('smoke-disadvantage',{duration:1,remaining:1,sourceId:effectSource,sourceActorKey:actor.key,label:'Дымный след',labelUk:'Димний слід',icon:'◌',color:'#82919b',attackDisadvantage:true}),smokeResult=applyStatusDomainOperation(target,{statusKey:'smoke-disadvantage',enable:true,effect:smokeEffect});target.statuses=smokeResult.statuses;target.statusEffects=smokeResult.statusEffects;order[targetIndex]=target;if(results[listIndex]){results[listIndex].statuses=['smoke-disadvantage'];results[listIndex].beforeStatuses=results[listIndex].beforeStatuses||[];}});
            var mistToken=combatEntryToken(room,actor),mistTarget=request.target&&request.target.x!=null&&request.target.y!=null?{x:Math.max(0,Math.min(100,Number(request.target.x))),y:Math.max(0,Math.min(100,Number(request.target.y)))}:null;if(mistToken&&mistTarget)abilityPullMovements.push({kind:'teleport',tokenId:String(mistToken.id||''),targetKey:String(actor.key||''),name:String(actor.name||'Заклинатель'),fromX:Number(mistToken.x)||0,fromY:Number(mistToken.y)||0,toX:mistTarget.x,toY:mistTarget.y,cells:Math.max(0,Number(combatEntryDistance(room,actor,{scenePoint:mistTarget}))||0)});
          }else if((effect.playbackVariant==='pull'||effect.pullTowardPoint)&&Math.max(0,Number(effect.pullCells)||0)>0){
            var pullActorPoint=effect.pullTowardPoint&&effect.areaAnchorPoint?effect.areaAnchorPoint:combatEntryScenePoint(room,actor),pullCells=Math.max(0,Math.min(effect.pullTowardPoint?5:2,Number(effect.pullCells)||0));
            results.forEach(function(result,listIndex){if(result.success)return;var targetIndex=targetIndexes[listIndex],target=order[targetIndex],token=combatEntryToken(room,target);if(!pullActorPoint||!token)return;var fromX=Math.max(0,Math.min(100,Number(token.x)||0)),fromY=Math.max(0,Math.min(100,Number(token.y)||0)),dx=(pullActorPoint.x-fromX)*pullWidth/100,dy=(pullActorPoint.y-fromY)*pullHeight/100,distance=Math.sqrt(dx*dx+dy*dy);if(distance<=.001)return;var stopDistance=effect.pullTowardPoint?0:1,move=Math.min(pullCells,Math.max(0,distance-stopDistance)),toX=Math.max(0,Math.min(100,fromX+(dx/distance*move)/pullWidth*100)),toY=Math.max(0,Math.min(100,fromY+(dy/distance*move)/pullHeight*100));abilityPullMovements.push({kind:effect.pullTowardPoint?'gravity':'pull',tokenId:String(token.id||''),targetKey:String(target.key||''),name:String(target.name||'Цель'),fromX:fromX,fromY:fromY,toX:toX,toY:toY,cells:Number(move.toFixed(2))});});
          }
          if(effect.pullTowardPoint&&effect.collisionDamageFormula&&abilityPullMovements.length>1){var collidingMovements=abilityPullMovements.filter(function(first,index,list){return list.some(function(second,secondIndex){if(index===secondIndex)return false;var collisionDx=(first.toX-second.toX)*pullWidth/100,collisionDy=(first.toY-second.toY)*pullHeight/100;return Math.sqrt(collisionDx*collisionDx+collisionDy*collisionDy)<=.75;});});if(collidingMovements.length>1){var collisionRoll=workflowApproval&&workflowApproval.collisionRoll?workflowApproval.collisionRoll:rollFormula(effect.collisionDamageFormula,false);collidingMovements.forEach(function(movement){var result=results.find(function(item){return item&&String(item.key)===String(movement.targetKey);}),targetIndex=order.findIndex(function(entry){return entry&&String(entry.key)===String(movement.targetKey);}),target=targetIndex>=0?order[targetIndex]:null;if(!result||!target)return;var collisionTraits=combatStatusDamageTraits(target,damageType),collisionImmune=combatHasDamageTrait(target.immunities,damageType),collisionResisted=combatHasDamageTrait(target.resistances,damageType)||collisionTraits.resisted,collisionVulnerable=combatHasDamageTrait(target.vulnerabilities,damageType)||collisionTraits.vulnerable,collisionDamage=Math.max(0,Number(collisionRoll.total)||0);if(collisionImmune)collisionDamage=0;else if(collisionResisted&&!collisionVulnerable)collisionDamage=Math.floor(collisionDamage/2);else if(collisionVulnerable&&!collisionResisted)collisionDamage*=2;var collisionVitals=applyVitalsDomainOperation(Object.assign({},target,{hpMax:combatEffectiveHpMax(target)}),{damage:collisionDamage});target.hp=collisionVitals.hp;target.tempHp=collisionVitals.tempHp;syncCombatZeroHp(target,collisionVitals.beforeHp,actor.key,castStamp);order[targetIndex]=target;result.damage+=collisionDamage;result.damageRolls=(result.damageRolls||[]).concat(collisionRoll.rolls||[]);result.absorbed=Math.max(0,Number(result.absorbed)||0)+collisionVitals.absorbed;result.hp=target.hp;result.tempHp=target.tempHp;result.immune=result.immune||collisionImmune;result.resisted=result.resisted||collisionResisted;result.vulnerable=result.vulnerable||collisionVulnerable;result.energyResisted=result.energyResisted||collisionTraits.resisted;result.collisionDamage=collisionDamage;result.collisionRollTotal=Math.max(0,Number(collisionRoll.total)||0);});}}
          var spellConcentrationChecks=[];results.forEach(function(result,listIndex){var targetIndex=targetIndexes[listIndex],target=order[targetIndex],check=createConcentrationCheck(room,target,Math.max(0,Number(result.damage)||0)-Math.max(0,Number(result.absorbed)||0),castStamp);if(!check)return;if(target.uid){spellConcentrationChecks.push(check);return;}var natural=rollDie(20),modifier=combatStat(target,'con'),itemRolls=[],itemBonus=0;(check.bonusDice||[]).forEach(function(item){var rolled=rollFormula(item.formula,false);itemBonus+=Number(rolled.total)||0;itemRolls=itemRolls.concat(rolled.rolls||[]);});var total=natural+modifier+itemBonus,success=natural===20||(natural!==1&&total>=check.dc);check=Object.assign({},check,{status:'resolved',roll:natural,modifier:modifier,itemBonus:itemBonus,itemBonusRolls:itemRolls,total:total,success:success,resolvedAt:castStamp,rolledBy:'master'});spellConcentrationChecks.push(check);if(!success){var broken=breakConcentrationSource(room,order,check.sourceId);order=broken.order;broken.touched.forEach(function(index){if(concentrationTouched.indexOf(index)<0)concentrationTouched.push(index);});}});
          if(sourceDamageRoll&&targetIndexes.indexOf(actorIndex)<0){var sourceCheck=createConcentrationCheck(room,order[actorIndex],sourceDamage,castStamp);if(sourceCheck){if(sourceCheck.uid)spellConcentrationChecks.push(sourceCheck);else{var sourceTarget=order[actorIndex],sourceNatural=rollDie(20),sourceModifier=combatStat(sourceTarget,'con'),sourceTotal=sourceNatural+sourceModifier,sourceSuccess=sourceNatural===20||(sourceNatural!==1&&sourceTotal>=sourceCheck.dc);sourceCheck=Object.assign({},sourceCheck,{status:'resolved',roll:sourceNatural,rolls:[sourceNatural],modifier:sourceModifier,itemBonus:0,itemBonusRolls:[],total:sourceTotal,success:sourceSuccess,resolvedAt:castStamp,rolledBy:'master'});spellConcentrationChecks.push(sourceCheck);if(!sourceSuccess){var sourceBroken=breakConcentrationSource(room,order,sourceCheck.sourceId);order=sourceBroken.order;sourceBroken.touched.forEach(function(index){if(concentrationTouched.indexOf(index)<0)concentrationTouched.push(index);});}}}}
          if(cost!=='free')economy[cost]=Math.max(0,Number(economy[cost]||0)-1);if(effect.lockRemainingTurn===true){economy.short=0;economy.movement=0;}if(restrictions.slowed&&(cost==='long'||cost==='short')){economy.long=0;economy.short=0;}order[actorIndex].economy=economy;if(effect.concentration)order[actorIndex].concentration={sourceId:effectSource,abilityKey:effect.key||'',name:effect.name||'Способность',startedAt:castStamp,durationRounds:effect.durationRounds||0};
          var stamp=now(),updates={};updates['combat/order']=order;updates['combat/updatedAt']=stamp;if(!masterControlled){updates['members/'+requestUid+'/actionRequest/status']='approved';updates['members/'+requestUid+'/actionRequest/resolvedAt']=stamp;updates['members/'+requestUid+'/actionOperationIds']=rememberActionOperation(member.actionOperationIds,request.id,stamp);}if(consumedAbilityLearningAttackEffects.length&&actor.uid){updates['members/'+actor.uid+'/character/spellLearningEffects']=actor.spellLearningEffects||[];updates['members/'+actor.uid+'/character/revision']=firebase.increment(1);updates['members/'+actor.uid+'/character/updatedAt']=stamp;updates['members/'+actor.uid+'/character/updatedBy']=user.uid;updates['members/'+actor.uid+'/character/source']='learning-attack-penalty-consumed';}
          spellConcentrationChecks.forEach(function(check){if(check&&check.uid&&check.status==='roll-requested')updates['members/'+check.uid+'/concentrationCheck']=check;});
          if(!masterControlled&&resourceMutation&&resourceMutation.changed){updates['members/'+requestUid+'/character/abilityUsage/'+resourceKey]=Object.assign({},resourceMutation.state,{updatedAt:stamp});}
          if(!masterControlled)itemMutations.forEach(function(mutation){updates['members/'+requestUid+'/character/abilityUsage/'+mutation.resourceKey]=Object.assign({},mutation.state,{updatedAt:stamp,updatedBy:user.uid});});
          if(sourceDamageRoll&&targetIndexes.indexOf(actorIndex)<0){var sourceEntry=order[actorIndex];if(sourceEntry.uid){updates['members/'+sourceEntry.uid+'/character/hpCur']=sourceEntry.hp;updates['members/'+sourceEntry.uid+'/character/deathSaves']=sourceEntry.zeroHp||null;}if(sourceEntry.tokenId){(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,index){if(token&&String(token.id)===String(sourceEntry.tokenId))updates['scene/tokens/'+index+'/hp']=sourceEntry.hp;});Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,index){if(token&&String(token.id)===String(sourceEntry.tokenId))updates['zones/'+zoneId+'/tokens/'+index+'/hp']=sourceEntry.hp;});});}}
          targetIndexes.forEach(function(targetIndex,listIndex){var target=order[targetIndex],result=results[listIndex],targetTokenId=String(target.tokenId||target.uid&&('hero-'+target.uid)||'');if(target.uid){updates['members/'+target.uid+'/character/hpCur']=result.hp;updates['members/'+target.uid+'/character/hpMax']=target.hpMax;updates['members/'+target.uid+'/character/statusBaseHpMax']=target.statusBaseHpMax||null;updates['members/'+target.uid+'/character/tempHp']=result.tempHp;updates['members/'+target.uid+'/character/deathSaves']=target.zeroHp||null;updates['members/'+target.uid+'/character/statuses']=target.statuses||[];updates['members/'+target.uid+'/character/statusEffects']=target.statusEffects||[];}if(targetTokenId){(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,index){if(token&&String(token.id)===targetTokenId){updates['scene/tokens/'+index+'/hp']=result.hp;updates['scene/tokens/'+index+'/hpMax']=target.hpMax;updates['scene/tokens/'+index+'/statusBaseHpMax']=target.statusBaseHpMax||null;updates['scene/tokens/'+index+'/tempHp']=result.tempHp;updates['scene/tokens/'+index+'/statuses']=target.statuses||[];updates['scene/tokens/'+index+'/statusEffects']=target.statusEffects||[];}});Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,index){if(token&&String(token.id)===targetTokenId){updates['zones/'+zoneId+'/tokens/'+index+'/hp']=result.hp;updates['zones/'+zoneId+'/tokens/'+index+'/hpMax']=target.hpMax;updates['zones/'+zoneId+'/tokens/'+index+'/statusBaseHpMax']=target.statusBaseHpMax||null;updates['zones/'+zoneId+'/tokens/'+index+'/tempHp']=result.tempHp;updates['zones/'+zoneId+'/tokens/'+index+'/statuses']=target.statuses||[];updates['zones/'+zoneId+'/tokens/'+index+'/statusEffects']=target.statusEffects||[];}});});}});
          abilityPullMovements.forEach(function(movement){(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,index){if(token&&String(token.id)===movement.tokenId){updates['scene/tokens/'+index+'/x']=movement.toX;updates['scene/tokens/'+index+'/y']=movement.toY;}});Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,index){if(token&&String(token.id)===movement.tokenId){updates['zones/'+zoneId+'/tokens/'+index+'/x']=movement.toX;updates['zones/'+zoneId+'/tokens/'+index+'/y']=movement.toY;}});});});
          concentrationTouched.forEach(function(index){if(targetIndexes.indexOf(index)>=0)return;var target=order[index];if(target.uid){updates['members/'+target.uid+'/character/statuses']=target.statuses||[];updates['members/'+target.uid+'/character/statusEffects']=target.statusEffects||[];}if(target.tokenId){(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,tokenIndex){if(token&&String(token.id)===String(target.tokenId)){updates['scene/tokens/'+tokenIndex+'/statuses']=target.statuses||[];updates['scene/tokens/'+tokenIndex+'/statusEffects']=target.statusEffects||[];}});Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,tokenIndex){if(token&&String(token.id)===String(target.tokenId)){updates['zones/'+zoneId+'/tokens/'+tokenIndex+'/statuses']=target.statuses||[];updates['zones/'+zoneId+'/tokens/'+tokenIndex+'/statusEffects']=target.statusEffects||[];}});});}});
          function abilityResultStatusLabel(status,uk){var key=normalizeCombatStatusKey(status),definition=combatStatusEffectForKey(key,{}),custom={'energy-ward':uk?'Енергетичний захист':'Энергетическая защита','smoke-disadvantage':uk?'Димний слід':'Дымный след','psychic-screech':uk?'Збита думка':'Сбитая мысль','hypnotic-trance':uk?'Гіпнотичний транс':'Гипнотический транс','reaction-lock':uk?'Без реакцій · електричний шок':'Без реакций · электрический шок'};if(key==='energy-ward'){var energy=String(uk&&effect.energyLabelUk||effect.energyLabel||effect.energyResistance||'').trim();if(energy)custom[key]+=' · '+energy;}return String(custom[key]||uk&&definition.labelUk||definition.label||key||(uk?'стан':'состояние'));}
          var summaries=results.map(function(result){var outcome=mode==='save'?(result.success?'спасся':'провалил спасбросок'):mode==='attack'?(result.success?'попадание':'промах'):'эффект применён';return result.name+': '+outcome+(result.damage?' · урон '+result.damage:'')+(result.heal?' · лечение '+result.heal:'')+(result.tempHpGain?' · временные HP +'+result.tempHpGain:'')+(result.statuses.length?' · '+result.statuses.map(function(status){return abilityResultStatusLabel(status,false);}).join(', '):'');}),areaText=effect.areaMode==='circle'?' по кругу радиусом '+effect.areaRadius+' кл.':effect.areaMode==='line'?' линией длиной '+effect.areaRadius+' кл. и шириной '+effect.areaWidth+' кл.':effect.areaMode==='cone'?' конусом длиной '+effect.areaRadius+' кл.':'',areaTextUk=effect.areaMode==='circle'?' у колі радіусом '+effect.areaRadius+' кл.':effect.areaMode==='line'?' лінією завдовжки '+effect.areaRadius+' кл. і завширшки '+effect.areaWidth+' кл.':effect.areaMode==='cone'?' конусом завдовжки '+effect.areaRadius+' кл.':'',firstRoll=results.filter(function(result){return result.roll!=null;})[0]||{};
          var abilityEventId='combat-ability-'+stamp+'-'+Math.random();updates.combatEvent={id:abilityEventId,kind:'combat-ability',name:actor.name||request.name||'Участник',nameUk:actor.nameUk||actor.name||request.name||'Учасник',portrait:actor.portrait||'',text:(abilityConfusion.triggered?'Замешательство меняет цель. ':'')+'Применяет «'+(effect.name||'способность')+'»'+areaText+'. '+summaries.join('; ')+'.'+(effect.durationRounds?' Длительность: '+effect.durationRounds+' р.':'')+(effect.concentration?' Требует концентрации.':'')+(spellConcentrationChecks.some(function(check){return check.status==='roll-requested';})?' Назначен спасбросок концентрации.':''),ability:effect.name||'',abilityKey:effect.key||'',resolutionMode:mode,damageType:damageType,damageFormula:effect.damageFormula||effect.collisionDamageFormula||'',damageRolls:sharedAreaDamage?(sharedAreaDamage.rolls||[]).slice():results.reduce(function(list,result){return list.concat(result.damageRolls||[]);},[]),sharedDamageRoll:sharedAreaDamage?{formula:sharedAreaDamage.formula,rolls:(sharedAreaDamage.rolls||[]).slice(),total:sharedAreaDamage.total}:null,targetKeys:targetKeys,results:results,areaMode:effect.areaMode,areaRadius:effect.areaMode!=='manual'?effect.areaRadius:0,areaWidth:effect.areaMode==='line'?effect.areaWidth:0,areaAnchorKey:effect.areaMode!=='manual'?effect.areaAnchorKey:'',concentration:effect.concentration,concentrationChecks:spellConcentrationChecks,durationRounds:effect.durationRounds,roll:firstRoll.roll==null?null:firstRoll.roll,rolls:firstRoll.rolls||[],total:firstRoll.total==null?null:firstRoll.total,dc:firstRoll.dc==null?null:firstRoll.dc,success:results.every(function(result){return result.success;}),damage:results.reduce(function(sum,result){return sum+result.damage;},0),heal:results.reduce(function(sum,result){return sum+result.heal;},0),tempHp:results.reduce(function(sum,result){return sum+Math.max(0,Number(result.tempHpGain)||0);},0),ts:stamp,revealAt:stamp+(effect.playbackMode==='instant'?180:(firstRoll.roll!=null?3200:500))};updates.updatedAt=stamp;
          updates.combatEvent.actorKey=actor.key||'';
          updates.combatEvent.casterStatuses=sanitizeAbilityStatusKeys(effect.casterStatuses,4);
          updates.combatEvent.effectKind=String(effect.effectKind||'utility');
          updates.combatEvent.automationKey=String(effect.automationKey||'');
          updates.combatEvent.animationKey=String(effect.animationKey||'');
          updates.combatEvent.soundProfile=String(effect.soundProfile||'');
          if(workflowApproval)updates.combatEvent.itemModifiers=(workflowApproval.itemLedger||[]).filter(function(item){return item&&item.selected===true;}).map(function(item){return{id:String(item.id||''),sourceName:String(item.sourceName||''),operation:String(item.operation||''),stage:String(item.stage||''),dice:String(item.dice||''),targetKey:String(item.targetKey||'')};});
          updates.combatEvent.abilityUk=String(effect.nameUk||effect.name||'');
          updates.combatEvent.sourceDamage=sourceDamage;updates.combatEvent.sourceRawDamage=sourceRawDamage;updates.combatEvent.sourceDamageRolls=sourceDamageRoll&&sourceDamageRoll.rolls||[];updates.combatEvent.sourceBeforeHp=sourceBeforeHp;updates.combatEvent.sourceAfterHp=sourceDamageRoll?Math.max(0,sourceBeforeHp-sourceDamage):sourceBeforeHp;updates.combatEvent.martyr=martyr;
          if(effect.successDamageFormula||effect.failDamageFormula){updates.combatEvent.damageFormula=effect.successDamageFormula+' / '+effect.failDamageFormula;updates.combatEvent.damageRolls=results.reduce(function(list,result){return list.concat(result.damageRolls||[]);},[]);updates.combatEvent.sharedDamageRoll=null;}if(effect.areaMode==='square'){updates.combatEvent.areaWidth=effect.areaWidth;updates.combatEvent.text+=' Область: квадрат '+effect.areaWidth+'×'+effect.areaWidth+' кл.';}if(sourceDamageRoll){updates.combatEvent.text+=' Заклинатель теряет '+sourceDamage+' HP; передано лечения '+updates.combatEvent.heal+'.';updates.combatEvent.textUk=(updates.combatEvent.textUk||'')+' Заклинач втрачає '+sourceDamage+' HP; передано лікування '+updates.combatEvent.heal+'.';}var removedByAbility=results.reduce(function(list,result){return list.concat(result.removedStatuses||[]);},[]);if(removedByAbility.length){updates.combatEvent.removedStatuses=removedByAbility;updates.combatEvent.text+=' Проклятие снято.';updates.combatEvent.textUk=(updates.combatEvent.textUk||'')+' Прокляття знято.';}var severeResults=results.filter(function(result){return result.secondarySave;});if(severeResults.length){updates.combatEvent.secondarySaves=severeResults.map(function(result){return{key:result.key,save:result.secondarySave};});updates.combatEvent.text+=' Тяжёлый пробой: '+severeResults.map(function(result){return result.name+' — CON '+result.secondarySave.total+' против DC '+result.secondarySave.dc+(result.secondarySave.success?' успешно':result.secondarySave.consequence==='concentration-lost'?' провал, концентрация потеряна':' провал, предмет нужно уронить');}).join('; ')+'.';}
          var summariesUk=results.map(function(result){var outcome=mode==='save'?(result.success?'успішний ряткидок':'провалений ряткидок'):mode==='attack'?(result.success?'влучання':'промах'):'ефект застосовано';return (result.nameUk||result.name)+': '+outcome+(result.damage?' · шкода '+result.damage:'')+(result.heal?' · лікування '+result.heal:'')+(result.tempHpGain?' · тимчасові HP +'+result.tempHpGain:'')+(result.statuses.length?' · '+result.statuses.map(function(status){return abilityResultStatusLabel(status,true);}).join(', '):'');});updates.combatEvent.textUk=(actor.nameUk||actor.name||request.name||'Учасник')+' застосовує «'+(effect.nameUk||effect.name||'здібність')+'»'+areaTextUk+'. '+summariesUk.join('; ')+'.'+(effect.durationRounds?' Тривалість: '+effect.durationRounds+' р.':'')+(effect.concentration?' Потребує зосередження.':'');
          if(String(effect.automationKey||'')==='sweeping-strike-v1'){var sweepingEventTotal=workflowStaged?Math.max(0,Number(sweepingDamageTotal)||0):Math.max(0,Number(directSweepingDamage&&directSweepingDamage.total)||0),sweepingEventRolls=workflowStaged?[].concat(sweepingDamageRolls||[]):[].concat(directSweepingDamage&&directSweepingDamage.rolls||[]);updates.combatEvent.weapon=String(effect.weaponName||'Двуручное оружие');updates.combatEvent.weaponId=String(effect.weaponId||'');updates.combatEvent.damageSplit='ceil-half-per-target';updates.combatEvent.sharedDamageRoll={formula:String(effect.damageFormula||''),rolls:sweepingEventRolls,total:sweepingEventTotal};updates.combatEvent.damageRolls=sweepingEventRolls;updates.combatEvent.text+=' Один бросок атаки применён к обеим целям; общий урон '+sweepingEventTotal+' разделён пополам с округлением вверх.';updates.combatEvent.textUk+=' Один кидок атаки застосовано до обох цілей; спільну шкоду '+sweepingEventTotal+' розділено навпіл з округленням угору.';}
          if(String(effect.automationKey||'')==='storm-arrow-v1'){var stormEventTotal=workflowStaged?Math.max(0,Number(stormDamageTotal)||0):Math.max(0,Number(directStormDamage&&directStormDamage.total)||0),stormEventRolls=workflowStaged?[].concat(stormDamageRolls||[]):[].concat(directStormDamage&&directStormDamage.rolls||[]),stormEventDiscarded=workflowStaged?[].concat(stormDiscardedDamageRolls||[]):[].concat(directStormDamage&&directStormDamage.discardedRolls||[]);updates.combatEvent.weapon=String(effect.weaponName||'Дальнобойное оружие');updates.combatEvent.weaponId=String(effect.weaponId||'');updates.combatEvent.attackRollMode=String(firstRoll.rollMode||effect.attackRollMode||'disadvantage');updates.combatEvent.damageRollMode='disadvantage';updates.combatEvent.sharedDamageRoll={formula:String(effect.damageFormula||''),rolls:stormEventRolls,discardedRolls:stormEventDiscarded,total:stormEventTotal,rollMode:'disadvantage'};updates.combatEvent.damageRolls=stormEventRolls;updates.combatEvent.discardedDamageRolls=stormEventDiscarded;updates.combatEvent.turnLocked=true;updates.combatEvent.text+=' Один худший бросок атаки применён к обеим целям; из двух пулов урона выбран меньший ('+stormEventTotal+'), и каждая поражённая цель получает его полностью. Остаток хода заблокирован.';updates.combatEvent.textUk+=' Один гірший кидок атаки застосовано до обох цілей; із двох пулів шкоди обрано менший ('+stormEventTotal+'), і кожна уражена ціль отримує його повністю. Решту ходу заблоковано.';}
          if(String(effect.automationKey||'')==='rot-ray-v1'){var rotResult=results[0]||{},rotSave=rotResult.conditionalSave;updates.combatEvent.conditionalSaves=rotSave?[{key:rotResult.key,save:rotSave}]:[];updates.combatEvent.statusDurations=rotResult.statusDuration?[{key:rotResult.key,rounds:rotResult.statusDuration}]:[];if(rotResult.success&&rotSave){updates.combatEvent.text+=' После попадания CON '+rotSave.total+' против DC '+rotSave.dc+(rotSave.success?' — успех, отравления нет.':' — провал; Отравлен на '+rotResult.statusDuration+' р.');updates.combatEvent.textUk+=' Після влучання CON '+rotSave.total+' проти СК '+rotSave.dc+(rotSave.success?' — успіх, отруєння немає.':' — провал; Отруєний на '+rotResult.statusDuration+' р.');}if(rotResult.immune){updates.combatEvent.text+=' Иммунитет к яду блокирует урон и отравление.';updates.combatEvent.textUk+=' Імунітет до отрути блокує шкоду й отруєння.';}}
          if(sourceDamageRoll)updates.combatEvent.textUk+=' Заклинач втрачає '+sourceDamage+' HP; передано лікування '+updates.combatEvent.heal+'.';if(removedByAbility.length)updates.combatEvent.textUk+=' Прокляття знято.';if(effect.areaMode==='square')updates.combatEvent.textUk+=' Область: квадрат '+effect.areaWidth+'×'+effect.areaWidth+' кл.';if(severeResults.length)updates.combatEvent.textUk+=' Тяжкий пробій: '+severeResults.map(function(result){return (result.nameUk||result.name)+' — CON '+result.secondarySave.total+' проти СК '+result.secondarySave.dc+(result.secondarySave.success?' успішно':result.secondarySave.consequence==='concentration-lost'?' провал, зосередження втрачено':' провал, предмет треба впустити');}).join('; ')+'.';
          if(effect.zoneKind&&effect.areaAnchorPoint){var currentRound=Math.max(1,Number(combat.round)||1),spellZones=(Array.isArray(combat.spellZones)?combat.spellZones:[]).filter(function(zone){return zone&&Number(zone.expiresRound||0)>currentRound;}).slice(-11),spellZone={id:'spell-zone-'+stamp+'-'+Math.random(),kind:effect.zoneKind,shape:'circle',name:effect.name||'Магическая зона',nameUk:effect.nameUk||effect.name||'Магічна зона',point:{x:effect.areaAnchorPoint.x,y:effect.areaAnchorPoint.y},radius:effect.areaRadius,createdRound:currentRound,expiresRound:currentRound+Math.max(1,effect.durationRounds||1),sourceActorKey:String(actor.key||''),sourceId:effectSource};spellZones.push(spellZone);updates['combat/spellZones']=spellZones;updates.combatEvent.spellZone=spellZone;}
          if(abilityPullMovements.length){updates.combatEvent.movements=abilityPullMovements;var movementRu=effect.automationKey==='misty-transition-v1'?abilityPullMovements.map(function(movement){return movement.name+' телепортируется на '+movement.cells+' кл.';}):abilityPullMovements.map(function(movement){return movement.name+' притянута на '+movement.cells+' кл.';}),movementUk=effect.automationKey==='misty-transition-v1'?abilityPullMovements.map(function(movement){return movement.name+' телепортується на '+movement.cells+' кл.';}):abilityPullMovements.map(function(movement){return movement.name+' притягнуто на '+movement.cells+' кл.';});updates.combatEvent.text+=' '+movementRu.join(' ');updates.combatEvent.textUk=(updates.combatEvent.textUk||updates.combatEvent.text)+' '+movementUk.join(' ');var pulled=abilityPullMovements[0],mistTeleport=effect.automationKey==='misty-transition-v1';updates.lastMovement={id:'spell-move-'+stamp+'-'+pulled.tokenId,uid:'',tokenId:pulled.tokenId,name:pulled.name,kind:mistTeleport?'teleport':String(pulled.kind||'pull'),animationKey:mistTeleport?'misty-transition-v1':'',fromX:pulled.fromX,fromY:pulled.fromY,toX:pulled.toX,toY:pulled.toY,duration:mistTeleport?920:1100,startedAt:stamp};}
          var summonPoint=null;
          if(effect.effectKind==='summon'){
            var summonTarget=request.target&&typeof request.target==='object'?request.target:{};summonPoint={x:Math.max(0,Math.min(100,Number(summonTarget.x)==summonTarget.x?Number(summonTarget.x):50)),y:Math.max(0,Math.min(100,Number(summonTarget.y)==summonTarget.y?Number(summonTarget.y):50))};
            var automatedUndead=String(effect.automationKey||'')==='raise-undead-v1',summonVariant=effect.summonVariant==='fresh-undead'?'fresh-undead':'skeleton',summonCount=automatedUndead?Math.max(1,Math.min(summonVariant==='fresh-undead'?1:3,Number(effect.summonCount)||1)):1,sceneTokens=room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens.slice(0,60):[],summonTokens=[],summonEntries=[],baseId=String(request.id||stamp).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,78),sourceKey=String(effect.automationKey||effect.key||'summon').slice(0,80);
            if(automatedUndead){var existingSummons=sceneTokens.filter(function(token){var zeroState=String(token&&token.zeroHp&&token.zeroHp.state||'');return token&&String(token.summonedByUid||'')===String(abilityOwnerKey)&&String(token.summonSourceKey||'')===sourceKey&&Number(token.hp==null?token.hpMax:token.hp)>0&&zeroState!=='dead'&&(!Number(token.summonExpiresRound)||Number(token.summonExpiresRound)>Math.max(1,Number(combat.round)||1));}),otherVariant=existingSummons.some(function(token){return String(token.summonVariant||'skeleton')!==summonVariant;}),limit=summonVariant==='fresh-undead'?1:3;if(otherVariant)throw roomError('Сначала уберите ранее призванную нежить другого типа.','summon-limit',null,'Спочатку приберіть раніше прикликану нежить іншого типу.');if(existingSummons.length+summonCount>limit)throw roomError(summonVariant==='fresh-undead'?'У заклинателя уже есть свежая нежить.':'Одновременно можно иметь не больше 3 скелетов.','summon-limit',null,summonVariant==='fresh-undead'?'У заклинача вже є свіжа нежить.':'Одночасно можна мати не більше 3 скелетів.');}
            var boardWidth=Math.max(1,Number(room.scene&&room.scene.boardWidth)||32),boardHeight=Math.max(1,Number(room.scene&&room.scene.boardHeight)||20),offsets=[{x:0,y:0},{x:100/boardWidth,y:0},{x:-100/boardWidth,y:0}],summonHp=Math.max(1,Math.min(999,Number(effect.summonHp)||(summonVariant==='fresh-undead'?18:10))),summonAc=Math.max(0,Math.min(99,Number(effect.summonAc)||10)),summonSpeed=Math.max(0,Math.min(30,Number(effect.summonSpeed)||6)),summonInitiative=Math.max(-20,Math.min(20,Number(effect.summonInitiative)||0));
            for(var summonIndex=0;summonIndex<summonCount;summonIndex++){
              var summonTokenId='summon-'+baseId+(summonCount>1?'-'+(summonIndex+1):''),offset=offsets[summonIndex]||offsets[0],defaultName='Призыв · '+String(effect.name||'Существо').slice(0,68),defaultNameUk='Заклик · '+String(effect.nameUk||effect.name||'Істота').slice(0,68),summonName=automatedUndead?String(effect.summonName||(summonVariant==='fresh-undead'?'Свежая нежить':'Скелет')).slice(0,68):defaultName,summonNameUk=automatedUndead?String(effect.summonNameUk||(summonVariant==='fresh-undead'?'Свіжа нежить':'Скелет')).slice(0,68):defaultNameUk;if(automatedUndead&&summonCount>1){summonName+=' '+(summonIndex+1);summonNameUk+=' '+(summonIndex+1);}
              var summonToken=sceneTokens.filter(function(token){return token&&String(token.id)===summonTokenId;})[0]||{id:summonTokenId,type:'custom',disposition:'ally',name:summonName,nameUk:summonNameUk,image:automatedUndead?String(effect.iconAsset||'').slice(0,240):'',x:Math.max(1,Math.min(99,summonPoint.x+offset.x)),y:Math.max(1,Math.min(99,summonPoint.y+offset.y)),size:64,visible:true,hidden:false,locked:false,snap:true,color:automatedUndead?'#8665a0':'#7fcf91',sourceRef:automatedUndead?{type:'spell-summon',id:sourceKey,name:summonName,nameUk:summonNameUk,revision:1}:null,hp:summonHp,hpMax:summonHp,tempHp:0,ac:summonAc,speed:summonSpeed,initiative:summonInitiative,stats:automatedUndead?(summonVariant==='fresh-undead'?{str:2,dex:-1,int:-3,cha:-2,per:0,con:2}:{str:1,dex:1,int:-3,cha:-2,per:0,con:1}):{},weaponProfiles:automatedUndead?[{id:'undead-strike',name:summonVariant==='fresh-undead'?'Тяжёлый удар':'Ржавый клинок',nameUk:summonVariant==='fresh-undead'?'Важкий удар':'Іржавий клинок',damageFormula:summonVariant==='fresh-undead'?'1d8':'1d6',damageType:summonVariant==='fresh-undead'?'Дробящий':'Рубящий'}]:[],summonedByUid:String(abilityOwnerKey),summonedByKey:String(actor.key||''),summonSourceKey:sourceKey,summonVariant:summonVariant,summonExpiresRound:Math.max(1,Number(combat.round)||1)+Math.max(1,Number(effect.durationRounds)||10)};
              if(!sceneTokens.some(function(token){return token&&String(token.id)===summonTokenId;})){if(sceneTokens.length>=60)throw roomError('На сцене достигнут лимит жетонов.','scene-token-limit',null,'На сцені досягнуто межі жетонів.');sceneTokens.push(summonToken);}
              summonTokens.push(summonToken);
              if(automatedUndead&&!order.some(function(entry){return entry&&String(entry.tokenId||'')===summonTokenId;})){var summonEntry={key:'token:'+summonTokenId,tokenId:summonTokenId,uid:'',kind:'ally',name:summonName,nameUk:summonNameUk,portrait:summonToken.image||'',sourceRef:summonToken.sourceRef,level:1,roll:null,rolls:[],rollMode:'normal',bonus:summonInitiative,total:null,initiativeGroup:'spell-summon:'+sourceKey,orderHint:order.length,hp:summonHp,hpMax:summonHp,tempHp:0,ac:summonAc,stats:summonToken.stats||{},mastery:[],weaponProfiles:summonToken.weaponProfiles||[],resistances:[],vulnerabilities:summonVariant==='skeleton'?['blunt']:[],immunities:['poison'],statuses:[],statusEffects:[],economy:{long:1,short:1,reaction:1,movement:summonSpeed,movementMax:summonSpeed},joinedRound:Math.max(1,Number(combat.round)||1),joinedAt:stamp,summonedByUid:String(abilityOwnerKey),summonExpiresRound:summonToken.summonExpiresRound};order.push(summonEntry);summonEntries.push(summonEntry);}
            }
            summonTokens.forEach(function(summonToken){var summonTokenIndex=sceneTokens.findIndex(function(token){return token&&String(token.id||'')===String(summonToken.id||'');});if(summonTokenIndex>=0)updates['scene/tokens/'+summonTokenIndex]=summonToken;});updates['scene/revision']=stamp;updates['combat/order']=order;updates.combatEvent.summonPoint=summonPoint;updates.combatEvent.summonToken=summonTokens[0];updates.combatEvent.summonTokens=summonTokens;updates.combatEvent.summonVariant=summonVariant;if(summonEntries.length){updates.combatEvent.targetKeys=summonEntries.map(function(entry){return entry.key;});updates.combatEvent.results=summonEntries.map(function(entry){return{key:entry.key,name:entry.name,nameUk:entry.nameUk,success:true,damage:0,heal:0,statuses:[]};});}var summonSummaryRu=automatedUndead?(summonVariant==='fresh-undead'?'Поднята свежая нежить и добавлена в конец очереди.':(summonCount===1?'Поднят 1 скелет и добавлен в конец очереди.':'Поднято '+summonCount+' скелета и добавлено в конец очереди.')):'Точка призыва отмечена на карте.',summonSummaryUk=automatedUndead?(summonVariant==='fresh-undead'?'Піднято свіжу нежить і додано наприкінці черги.':(summonCount===1?'Піднято 1 скелет і додано наприкінці черги.':'Піднято '+summonCount+' скелети й додано наприкінці черги.')):'Точку заклику позначено на мапі.',summonActorRu=String(actor.name||request.name||'Участник'),summonActorUk=String(actor.nameUk||actor.name||request.name||'Учасник'),summonAbilityRu=String(effect.name||'способность'),summonAbilityUk=String(effect.nameUk||effect.name||'здібність');updates.combatEvent.text=summonActorRu+' применяет «'+summonAbilityRu+'». '+summonSummaryRu;updates.combatEvent.textUk=summonActorUk+' застосовує «'+summonAbilityUk+'». '+summonSummaryUk;
          }
          updates.combatEvent.areaAnchorPoint=effect.effectKind==='summon'?summonPoint:(effect.areaMode!=='manual'?effect.areaAnchorPoint:null);
          castDiagnostic.targetCount=targetKeys.length;
          castDiagnostic.targetKeys=targetKeys.slice();
          castDiagnostic.damage=updates.combatEvent.damage;
          castDiagnostic.heal=updates.combatEvent.heal;
          appendOperationEvent('ability-cast',castDiagnostic.id,'applying',castDiagnostic);
          return firebase.update(roomRef(session.code),updates).then(function(){
            castWriteCommitted=true;
            appendOperationEvent('ability-cast',castDiagnostic.id,'applied',castDiagnostic);
            return refreshRoom(session.code).then(function(){return api.getSnapshot();});
          });
        });
      }).catch(function(error){
        if(castDiagnostic)appendOperationEvent('ability-cast',castDiagnostic.id,castWriteCommitted?'resolve-refresh-failed':'resolve-failed',castDiagnostic,error);
        if(error&&['master-only','room-not-found','request-missing','roll-required','combat-missing','combat-participant-missing','combat-target-invalid','combat-weapon-invalid','combat-area-anchor','combat-not-turn','combat-zero-hp','combat-status-blocked','combat-action-spent','combat-target-range','combat-ability-preview-invalid','ability-exhausted','ability-battle-limit','item-effect-exhausted','summon-limit','summon-requirements','scene-token-limit'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    prepareCombatReaction: function (intent, participantKey) {
      var preparedIntent=normalizePreparedReactionInput(intent);
      var text=preparedIntent.text;
      participantKey = String(participantKey || '').slice(0, 160);
      if (!text) return Promise.reject(roomError('Опишите условие и действие реакции.', 'combat-reaction-empty'));
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        if (session.role !== 'master') return api.requestAction(text, 'combat-prepare', '', preparedIntent);
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length)throw roomError('Сейчас нет активного боя.','combat-missing');
          var turnIndex=Math.max(0,Math.min(order.length-1,Number(combat.turnIndex)||0)),index=-1;
          if(session.role==='master')index=participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):turnIndex;
          else index=order.findIndex(function(entry){return entry&&entry.uid===user.uid;});
          if(index<0)throw roomError('Участник боя не найден.','combat-participant-missing');
          if(index!==turnIndex)throw roomError('Подготовить реакцию можно только в свой ход.','combat-not-turn');
          var entry=combatEntryWithRoomStatuses(room,Object.assign({},order[index])),economy=Object.assign({long:1,short:1,reaction:1},entry.economy||{});
          var restrictions=combatRestrictions(entry);
          if(restrictions.blocked.long)throw roomError(restrictions.reasons[0]||'Текущее состояние запрещает долгое действие.','combat-status-blocked');
          if(Number(economy.long||0)<1)throw roomError('Долгое действие уже израсходовано.','combat-action-spent');
          if(entry.preparedReaction&&entry.preparedReaction.text)throw roomError('У участника уже есть подготовленное действие.','combat-reaction-exists');
          economy.long=Math.max(0,Number(economy.long||0)-1);
          if(restrictions.slowed)economy.short=0;
          entry.economy=economy;
          entry.preparedReaction=Object.assign({},preparedIntent,{preparedAt:now(),round:Number(combat.round||1)});order[index]=entry;
          var stamp=now(),eventId='combat-prepare-'+stamp+'-'+Math.random();
          return firebase.update(roomRef(session.code),{
            'combat/order':order,'combat/updatedAt':stamp,
            combatEvent:{id:eventId,kind:'combat-action',name:entry.name||'Участник',portrait:entry.portrait||'',text:'Готовит реакцию: «'+text+'».',actionType:'long',preparedReaction:entry.preparedReaction,ts:stamp},updatedAt:stamp
          }).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){
        if(error&&['combat-reaction-empty','combat-reaction-exists','room-required','room-not-found','combat-missing','combat-participant-missing','combat-not-turn','combat-action-spent','combat-status-blocked'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    triggerPreparedReaction: function (participantKey) {
      participantKey=String(participantKey||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();if(!session)throw roomError('Сначала войдите в комнату.','room-required');
        if(session.role!=='master')throw roomError('Исполнять подготовленные действия может только мастер.','master-only');
        var abortCode='';
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}
          if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length){abortCode='combat-missing';return;}
          if(combat.pendingPreparedAction&&combat.pendingPreparedAction.id){abortCode='combat-prepared-pending';return;}
          var index=participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):Number(combat.turnIndex)||0;
          if(index<0||!order[index]){abortCode='combat-participant-missing';return;}
          var entry=combatEntryWithRoomStatuses(room,Object.assign({},order[index])),prepared=entry.preparedReaction;
          if(!prepared||!prepared.text){abortCode='combat-reaction-missing';return;}
          var economy=Object.assign({reaction:1},entry.economy||{});
          var restrictions=combatRestrictions(entry);
          if(restrictions.blocked.reaction){abortCode='combat-status-blocked';return;}
          if(Number(economy.reaction||0)<1){abortCode='combat-action-spent';return;}
          economy.reaction=Math.max(0,Number(economy.reaction||0)-1);entry.economy=economy;entry.preparedReaction=null;order[index]=entry;
          var stamp=now(),opensResolution=['ranged-attack','melee-attack','use-item'].indexOf(String(prepared.actionKind||''))>=0,executionId=opensResolution?'prepared-execution-'+stamp+'-'+Math.random().toString(36).slice(2,7):'';
          room.combat.order=order;room.combat.updatedAt=stamp;
          if(opensResolution)room.combat.pendingPreparedAction={id:executionId,participantKey:String(entry.key||''),participantUid:String(entry.uid||''),actionKind:String(prepared.actionKind||'custom'),targetKey:String(prepared.targetKey||''),targetName:String(prepared.targetName||''),weaponId:String(prepared.weaponId||''),weaponName:String(prepared.weaponName||''),itemId:String(prepared.itemId||''),itemName:String(prepared.itemName||''),text:String(prepared.text||''),preparedReaction:prepared,stage:'ready',createdAt:stamp};
          room.combatEvent={id:'combat-trigger-'+String(prepared.requestId||stamp),kind:'combat-action',name:entry.name||'Участник',portrait:entry.portrait||'',text:'Срабатывает подготовленная реакция: «'+prepared.text+'».',actionType:'reaction',actorKey:entry.key||'',preparedReaction:prepared,pendingPreparedActionId:executionId,manualResolution:true,ts:stamp};
          room.updatedAt=stamp;return room;
        }).then(function(result){
          if(!result||!result.committed){
            var messages={'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Сейчас нет активного боя.','combat-prepared-pending':'Сначала завершите уже сработавшее подготовленное действие.','combat-participant-missing':'Участник боя не найден.','combat-reaction-missing':'Подготовленной реакции уже нет.','combat-action-spent':'Реакция в этом раунде уже израсходована.','combat-status-blocked':'Текущее состояние запрещает реакцию.'};
            throw roomError(messages[abortCode]||'Реакция не сработала.',abortCode||'combat-reaction-missing');
          }
          return refreshRoom(session.code).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){
        if(error&&['room-required','room-not-found','master-only','combat-missing','combat-prepared-pending','combat-participant-missing','combat-reaction-missing','combat-action-spent','combat-status-blocked'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    requestCombatReaction: function (memberUid, intent) {
      memberUid=String(memberUid||'').slice(0,160);intent=intent&&typeof intent==='object'?intent:{};
      var actionKind=['melee-attack','ranged-attack','defense','counterspell','custom'].indexOf(String(intent.actionKind||''))>=0?String(intent.actionKind):'custom';
      var actionText=String(intent.actionText||({ 'melee-attack':'Ближняя атака','ranged-attack':'Дальняя атака',defense:'Защититься',counterspell:'Контрзаклинание',custom:'Особая реакция' }[actionKind]||'Особая реакция')).trim().slice(0,120);
      var detail=String(intent.detail||'').trim().slice(0,240),targetKey=String(intent.targetKey||'').slice(0,160),targetName=String(intent.targetName||'').trim().slice(0,120),weaponId=String(intent.weaponId||'').slice(0,160),weaponName=String(intent.weaponName||'').trim().slice(0,120);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Запрашивать реакции может только мастер.','master-only');
        var abortCode='';
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[],member=room.members&&room.members[memberUid];
          if(!combat||!combat.active){abortCode='combat-missing';return;}if(!member||member.role!=='player'){abortCode='member-missing';return;}
          var index=order.findIndex(function(entry){return entry&&String(entry.uid||'')===memberUid;}),entry=index>=0?combatEntryWithRoomStatuses(room,Object.assign({},order[index])):null;
          if(!entry){abortCode='combat-participant-missing';return;}if(Number(entry.hp==null?entry.hpMax:entry.hp)<=0){abortCode='combat-zero-hp';return;}
          var economy=Object.assign({reaction:1},entry.economy||{}),restrictions=combatRestrictions(entry);
          if(restrictions.blocked.reaction){abortCode='combat-status-blocked';return;}if(Number(economy.reaction||0)<1){abortCode='combat-action-spent';return;}
          if(member.reactionRequest&&member.reactionRequest.status==='pending'){abortCode='combat-reaction-request-pending';return;}
          var stamp=now(),requestId='combat-reaction-'+stamp+'-'+Math.random().toString(36).slice(2,7);
          member.reactionRequest={id:requestId,status:'pending',stage:'player-choice',participantKey:String(entry.key||''),participantUid:memberUid,participantName:String(entry.name||member.name||'Игрок'),actionKind:actionKind,actionText:actionText,detail:detail,targetKey:targetKey,targetName:targetName,weaponId:weaponId,weaponName:weaponName,requestedBy:user.uid,createdAt:stamp};
          room.members[memberUid]=member;room.combat.updatedAt=stamp;room.combatEvent={id:'combat-reaction-request-'+requestId,kind:'combat-reaction-request',name:'Гейм-мастер',text:'Мастер предлагает '+String(entry.name||member.name||'игроку')+' реакцию: «'+actionText+'»'+(targetName?' → '+targetName:'')+'.',actionType:'reaction',actorKey:String(entry.key||''),targetKey:targetKey,manualResolution:true,ts:stamp};room.updatedAt=stamp;return room;
        }).then(function(result){if(!result||!result.committed){var messages={'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Сейчас нет активного боя.','member-missing':'Игрок больше не находится в комнате.','combat-participant-missing':'Герой игрока не участвует в бою.','combat-zero-hp':'Поверженный герой не может использовать обычную реакцию.','combat-status-blocked':'Текущее состояние запрещает реакцию.','combat-action-spent':'Реакция этого раунда уже потрачена.','combat-reaction-request-pending':'Игрок ещё не ответил на предыдущий запрос реакции.'};throw roomError(messages[abortCode]||'Не удалось запросить реакцию.',abortCode||'combat-reaction-request-failed');}return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-missing','member-missing','combat-participant-missing','combat-zero-hp','combat-status-blocked','combat-action-spent','combat-reaction-request-pending'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    useMasterCombatReaction: function (participantKey, intent) {
      participantKey=String(participantKey||'').slice(0,160);intent=intent&&typeof intent==='object'?intent:{};
      var actionKind=['melee-attack','ranged-attack','defense','counterspell','custom'].indexOf(String(intent.actionKind||''))>=0?String(intent.actionKind):'custom';
      var actionText=String(intent.actionText||({'melee-attack':'Ближняя атака','ranged-attack':'Дальняя атака',defense:'Защититься',counterspell:'Контрзаклинание',custom:'Особая реакция'}[actionKind]||'Особая реакция')).trim().slice(0,120),detail=String(intent.detail||'').trim().slice(0,240),targetKey=String(intent.targetKey||'').slice(0,160),targetName=String(intent.targetName||'').trim().slice(0,120),weaponId=String(intent.weaponId||'').slice(0,160),weaponName=String(intent.weaponName||'').trim().slice(0,120);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Использовать реакцию существа может только мастер.','master-only');var abortCode='';
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];if(!combat||!combat.active){abortCode='combat-missing';return;}
          var index=order.findIndex(function(entry){return entry&&String(entry.key||'')===participantKey;}),entry=index>=0?combatEntryWithRoomStatuses(room,Object.assign({},order[index])):null;
          if(!entry){abortCode='combat-participant-missing';return;}if(entry.uid){abortCode='combat-player-reaction-required';return;}if(Number(entry.hp==null?entry.hpMax:entry.hp)<=0){abortCode='combat-zero-hp';return;}
          var economy=Object.assign({reaction:1},entry.economy||{}),restrictions=combatRestrictions(entry),attack=['ranged-attack','melee-attack'].indexOf(actionKind)>=0;
          if(restrictions.blocked.reaction){abortCode='combat-status-blocked';return;}if(Number(economy.reaction||0)<1){abortCode='combat-action-spent';return;}
          if(attack&&combat.pendingPreparedAction&&combat.pendingPreparedAction.id){abortCode='combat-prepared-pending';return;}if(!attack&&combat.pendingReactionAction&&combat.pendingReactionAction.id){abortCode='combat-reaction-resolution-pending';return;}
          var stamp=now(),executionId='master-reaction-'+stamp+'-'+Math.random().toString(36).slice(2,7),execution={id:executionId,requestId:executionId,sourceKind:'master-reaction',participantKey:String(entry.key||''),participantUid:'',actionKind:actionKind,actionText:actionText,targetKey:targetKey,targetName:targetName,weaponId:weaponId,weaponName:weaponName,text:actionText+(detail?' · '+detail:''),stage:'ready',createdAt:stamp};
          economy.reaction=Math.max(0,Number(economy.reaction||0)-1);entry.economy=economy;order[index]=entry;combat.order=order;if(attack)combat.pendingPreparedAction=execution;else combat.pendingReactionAction=execution;
          combat.updatedAt=stamp;room.combatEvent={id:'combat-master-reaction-'+executionId,kind:'combat-reaction-answer',name:String(entry.name||'Существо'),portrait:String(entry.portrait||''),text:'Мастер использует реакцию «'+actionText+'»'+(targetName?' → '+targetName:'')+'.',actionType:'reaction',actorKey:String(entry.key||''),targetKey:targetKey,reactionAccepted:true,manualResolution:true,ts:stamp};room.updatedAt=stamp;return room;
        }).then(function(result){if(!result||!result.committed){var messages={'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Сейчас нет активного боя.','combat-participant-missing':'Существо больше не участвует в бою.','combat-player-reaction-required':'Реакция героя игрока требует его подтверждения.','combat-zero-hp':'Поверженное существо не может использовать реакцию.','combat-status-blocked':'Текущее состояние запрещает реакцию.','combat-action-spent':'Реакция этого раунда уже потрачена.','combat-prepared-pending':'Сначала завершите другое сработавшее действие.','combat-reaction-resolution-pending':'Сначала завершите другую реакцию.'};throw roomError(messages[abortCode]||'Не удалось использовать реакцию.',abortCode||'combat-reaction-failed');}return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-missing','combat-participant-missing','combat-player-reaction-required','combat-zero-hp','combat-status-blocked','combat-action-spent','combat-prepared-pending','combat-reaction-resolution-pending'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    answerCombatReaction: function (requestId, accepted, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,180);accepted=accepted===true;simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Ответить на реакцию может только игрок.','player-only');var abortCode='',requestUid=session.role==='master'?simulatedPlayerUid:user.uid;
        if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}if(session.role==='master'&&room.masterUid!==user.uid){abortCode='master-only';return;}var member=room.members&&room.members[requestUid],request=member&&member.reactionRequest;
          if(!member||!request||String(request.id||'')!==requestId){abortCode='combat-reaction-request-missing';return;}
          if(request.status!=='pending')return room;
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];if(!combat||!combat.active){abortCode='combat-missing';return;}
          var index=order.findIndex(function(entry){return entry&&String(entry.uid||'')===String(requestUid);});if(index<0){abortCode='combat-participant-missing';return;}
          var entry=combatEntryWithRoomStatuses(room,Object.assign({},order[index])),stamp=now();
          request=Object.assign({},request,{status:accepted?'accepted':'declined',stage:accepted?'accepted':'declined',resolvedAt:stamp});member.reactionRequest=request;room.members[requestUid]=member;
          if(accepted){
            var economy=Object.assign({reaction:1},entry.economy||{}),restrictions=combatRestrictions(entry);if(restrictions.blocked.reaction){abortCode='combat-status-blocked';return;}if(Number(economy.reaction||0)<1){abortCode='combat-action-spent';return;}
            var attack=['ranged-attack','melee-attack'].indexOf(String(request.actionKind||''))>=0;if(attack&&combat.pendingPreparedAction&&combat.pendingPreparedAction.id){abortCode='combat-prepared-pending';return;}if(!attack&&combat.pendingReactionAction&&combat.pendingReactionAction.id){abortCode='combat-reaction-resolution-pending';return;}
            var automatedRetaliation=request.sourceKind==='automated-ability-reaction'&&request.automationKey===RETALIATION_SPIKE_AUTOMATION;
            if(automatedRetaliation){
              var retaliationProfile=automatedSpellProfileById(RETALIATION_SPIKE_ID),retaliationTarget=order.find(function(candidate){return candidate&&String(candidate.key||'')===String(request.targetKey||'');});
              if(!retaliationProfile||!member.character||!characterHasPreparedSpell(member.character,RETALIATION_SPIKE_ID)){abortCode='spell-not-prepared';return;}
              if(!retaliationTarget||Math.max(0,Number(retaliationTarget.hp==null?retaliationTarget.hpMax:retaliationTarget.hp)||0)<=0){abortCode='combat-target-down';return;}
              var retaliationMax=Math.max(1,Number(request.resourceMax)||Number(retaliationProfile.maxUses)||2),retaliationMutation=applyAbilityUsageDomainOperation(member.character.abilityUsage,RETALIATION_SPIKE_KEY,{delta:1,max:retaliationMax,preserveExistingMax:false,scopeKey:combatBattleScopeKey(combat),scopeKind:'battle',resetWhenScopeChanges:true,updatedAt:stamp,updatedBy:user.uid});
              if(!retaliationMutation||retaliationMutation.used-retaliationMutation.previousUsed<1){abortCode='ability-exhausted';return;}
              member.character.abilityUsage=retaliationMutation.usage;member.character.revision=Math.max(0,Number(member.character.revision)||0)+1;member.character.updatedAt=stamp;member.character.updatedBy=user.uid;member.character.source='retaliation-spike-reaction';
              var existingDebt=entry.longActionDebt&&typeof entry.longActionDebt==='object'?entry.longActionDebt:{count:0};entry.longActionDebt={count:Math.max(1,Math.min(4,(Number(existingDebt.count)||0)+Math.max(1,Number(request.nextTurnLongActionDebt)||1))),sourceId:RETALIATION_SPIKE_ID,sourceName:'Ответный Шип',sourceNameUk:'Шип відплати',createdAt:stamp};
            }
            economy.reaction=Math.max(0,Number(economy.reaction||0)-1);entry.economy=economy;order[index]=entry;combat.order=order;
            var execution={id:'reaction-execution-'+requestId,requestId:requestId,sourceKind:automatedRetaliation?'automated-ability-reaction':'reaction-request',automationKey:automatedRetaliation?RETALIATION_SPIKE_AUTOMATION:'',sourceId:automatedRetaliation?RETALIATION_SPIKE_ID:'',participantKey:String(entry.key||''),participantUid:String(requestUid),actionKind:String(request.actionKind||'custom'),actionText:String(request.actionText||'Реакция'),actionTextUk:String(request.actionTextUk||request.actionText||'Реакція'),targetKey:String(request.targetKey||''),targetName:String(request.targetName||''),weaponId:String(request.weaponId||''),weaponName:String(request.weaponName||''),text:String(request.actionText||'Реакция')+(request.detail?' · '+String(request.detail):''),textUk:String(request.actionTextUk||request.actionText||'Реакція')+(request.detailUk?' · '+String(request.detailUk):''),stage:'ready',createdAt:stamp};
            if(attack)combat.pendingPreparedAction=execution;else combat.pendingReactionAction=execution;
          }
          combat.updatedAt=stamp;room.combatEvent={id:'combat-reaction-answer-'+requestId,kind:'combat-reaction-answer',name:String(entry.name||member.name||'Игрок'),portrait:String(entry.portrait||''),text:accepted?'Принимает предложенную реакцию «'+String(request.actionText||'реакция')+'». Реакция потрачена.':'Пропускает предложенную реакцию «'+String(request.actionText||'реакция')+'».',textUk:accepted?'Приймає запропоновану реакцію «'+String(request.actionTextUk||request.actionText||'реакція')+'». Реакцію витрачено.':'Пропускає запропоновану реакцію «'+String(request.actionTextUk||request.actionText||'реакція')+'».',actionType:'reaction',actorKey:String(entry.key||''),targetKey:String(request.targetKey||''),reactionAccepted:accepted,automationKey:String(request.automationKey||''),manualResolution:true,ts:stamp};room.updatedAt=stamp;return room;
        }).then(function(result){if(!result||!result.committed){var messages={'room-not-found':'Комната больше недоступна.','combat-reaction-request-missing':'Запрос реакции уже закрыт.','combat-missing':'Сейчас нет активного боя.','combat-participant-missing':'Ваш герой не участвует в бою.','combat-status-blocked':'Текущее состояние запрещает реакцию.','combat-action-spent':'Реакция этого раунда уже потрачена.','combat-prepared-pending':'Мастер сначала должен завершить другое сработавшее действие.','combat-reaction-resolution-pending':'Мастер сначала должен завершить другую реакцию.','spell-not-prepared':'«Ответный Шип» больше не подготовлен.','ability-exhausted':'Оба применения «Ответного Шипа» в этом бою уже потрачены.','combat-target-down':'Источник урона уже повержен.'};throw roomError(messages[abortCode]||'Не удалось ответить на реакцию.',abortCode||'combat-reaction-request-missing');}return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
      }).catch(function(error){if(error&&['player-only','master-only','room-not-found','combat-reaction-request-missing','combat-missing','combat-participant-missing','combat-status-blocked','combat-action-spent','combat-prepared-pending','combat-reaction-resolution-pending','spell-not-prepared','ability-exhausted','combat-target-down'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    acknowledgeCombatReaction: function (requestId, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,180);simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);return ensureReady().then(function(user){var session=readSession();if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Подтвердить результат может только игрок.','player-only');var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');return readRoom(session.code).then(function(room){if(session.role==='master'&&room&&room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');var request=room&&room.members&&room.members[requestUid]&&room.members[requestUid].reactionRequest;if(!request||String(request.id||'')!==requestId||request.status==='pending')throw roomError('Ответ на реакцию ещё не готов.','combat-reaction-request-missing');var updates={};updates['members/'+requestUid+'/reactionRequest']=null;updates.updatedAt=now();return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});});}).catch(function(error){if(error&&['player-only','master-only','combat-reaction-request-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    cancelCombatReactionRequest: function (memberUid, requestId) {
      memberUid=String(memberUid||'').slice(0,160);requestId=String(requestId||'').slice(0,180);return ensureReady().then(function(user){var session=readSession();if(!session||session.role!=='master')throw roomError('Отменить запрос может только мастер.','master-only');return readRoom(session.code).then(function(room){if(!room||room.masterUid!==user.uid)throw roomError('Комната больше недоступна.','room-not-found');var request=room.members&&room.members[memberUid]&&room.members[memberUid].reactionRequest;if(!request||String(request.id||'')!==requestId||request.status!=='pending')throw roomError('Запрос реакции уже закрыт.','combat-reaction-request-missing');var stamp=now(),updates={};updates['members/'+memberUid+'/reactionRequest']=Object.assign({},request,{status:'cancelled',stage:'cancelled',resolvedAt:stamp});updates.combatEvent={id:'combat-reaction-cancel-'+requestId,kind:'combat-reaction-answer',name:'Гейм-мастер',text:'Мастер отменяет запрос реакции «'+String(request.actionText||'реакция')+'».',actionType:'reaction',actorKey:String(request.participantKey||''),manualResolution:true,ts:stamp};updates.updatedAt=stamp;return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});});}).catch(function(error){if(error&&['master-only','room-not-found','combat-reaction-request-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    finishPendingReaction: function (executionId, note) {
      executionId=String(executionId||'').slice(0,180);note=String(note||'').trim().slice(0,240);return ensureReady().then(function(user){var session=readSession();if(!session||session.role!=='master')throw roomError('Завершить реакцию может только мастер.','master-only');var abortCode='';return firebase.runTransaction(roomRef(session.code),function(room){if(!room){abortCode='room-not-found';return;}if(room.masterUid!==user.uid){abortCode='master-only';return;}var combat=room.combat,pending=combat&&combat.pendingReactionAction;if(!pending||String(pending.id||'')!==executionId){abortCode='combat-reaction-resolution-missing';return;}var stamp=now();combat.pendingReactionAction=null;combat.updatedAt=stamp;room.combatEvent={id:'combat-reaction-finish-'+executionId,kind:'combat-reaction-result',name:'Гейм-мастер',text:'Реакция «'+String(pending.actionText||pending.text||'реакция')+'» завершена.'+(note?' '+note:''),actionType:'reaction',actorKey:String(pending.participantKey||''),targetKey:String(pending.targetKey||''),manualResolution:true,ts:stamp};room.updatedAt=stamp;return room;}).then(function(result){if(!result||!result.committed)throw roomError(abortCode==='room-not-found'?'Комната больше недоступна.':'Реакция уже завершена.',abortCode||'combat-reaction-resolution-missing');return refreshRoom(session.code).then(function(){return api.getSnapshot();});});}).catch(function(error){if(error&&['master-only','room-not-found','combat-reaction-resolution-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    cancelPendingPreparedAction: function (executionId) {
      executionId=String(executionId||'').slice(0,180);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Отменить исполнение может только мастер.','master-only');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          if(room.masterUid!==user.uid)throw roomError('Эта комната принадлежит другому мастеру.','master-only');
          var combat=room.combat,pending=combat&&combat.pendingPreparedAction;
          if(!pending||!pending.id||executionId&&String(pending.id)!==executionId)throw roomError('Сработавшего подготовленного действия уже нет.','combat-prepared-missing');
          var stamp=now(),updates={};updates['combat/pendingPreparedAction']=null;updates['combat/updatedAt']=stamp;
          updates.combatEvent={id:'combat-prepared-cancel-'+stamp,kind:'combat-prepare-cancelled',name:'Гейм-мастер',text:'Мастер отменяет исполнение подготовленной реакции «'+String(pending.text||'действие')+'». Реакция остаётся потраченной.',actionType:'reaction',actorKey:String(pending.participantKey||''),ts:stamp};updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-prepared-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    resolvePendingPreparedItem: function (executionId, decision) {
      executionId=String(executionId||'').slice(0,180);decision=decision&&typeof decision==='object'?decision:{};
      var consume=decision.consume===true,note=String(decision.note||'').trim().slice(0,240),operationId=('prepared-item-'+executionId+'-'+(consume?'consume':'keep')).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,180);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||session.role!=='master')throw roomError('Решить применение предмета может только мастер.','master-only');
        var abortCode='',duplicate=false;
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}
          if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var combat=room.combat,applied=combat&&Array.isArray(combat.appliedPreparedOperationIds)?combat.appliedPreparedOperationIds.slice():[];
          if(applied.indexOf(operationId)>=0){duplicate=true;return room;}
          var pending=combat&&combat.pendingPreparedAction;
          if(!combat||!combat.active){abortCode='combat-missing';return;}
          if(!pending||String(pending.id||'')!==executionId||pending.actionKind!=='use-item'){abortCode='combat-prepared-missing';return;}
          var uid=String(pending.participantUid||''),member=uid&&room.members&&room.members[uid],character=member&&member.character;
          if(!character){abortCode='character-missing';return;}
          var inventory=Array.isArray(character.inventoryItems)?character.inventoryItems:[],itemIndex=inventory.findIndex(function(item){return item&&String(item.itemId||item.id||'')===String(pending.itemId||'');});
          if(itemIndex<0){abortCode='inventory-item-missing';return;}
          var item=inventory[itemIndex],quantity=Math.max(1,Math.floor(Number(item.qty)||1));
          if(consume){
            var store=syncOutbox();if(!store||!store.applyInventoryOperations||!store.fieldSignature){abortCode='inventory-operation-unavailable';return;}
            var operation=quantity>1?{type:'update',field:'inventoryItems',itemId:String(item.itemId||item.id||''),baseSignature:store.fieldSignature(item),item:Object.assign({},item,{qty:quantity-1})}:{type:'remove',field:'inventoryItems',itemId:String(item.itemId||item.id||''),baseSignature:store.fieldSignature(item)};
            var inventoryResult=store.applyInventoryOperations(character,[operation],{updatedAt:now(),updatedBy:user.uid,source:'prepared-item-use',operationId:operationId});
            if(!inventoryResult.ok){abortCode=inventoryResult.error||'inventory-operation-failed';return;}
            room.members[uid].character=inventoryResult.character;
          }
          var stamp=now();applied.push(operationId);combat.appliedPreparedOperationIds=applied.slice(-80);combat.pendingPreparedAction=null;combat.updatedAt=stamp;
          room.combatEvent={id:'combat-prepared-item-'+executionId,operationId:operationId,kind:'combat-item',name:String(member.name||character.name||'Герой'),portrait:String(character.portrait||''),text:'Использует подготовленный предмет «'+String(item.name||pending.itemName||'Предмет')+'»'+(pending.targetName?' → '+String(pending.targetName):'')+'. '+(consume?'Списана 1 единица.':'Расход не применён.')+(note?' Решение мастера: '+note:''),actionType:'reaction',actorKey:String(pending.participantKey||''),targetKey:String(pending.targetKey||''),itemId:String(pending.itemId||''),itemName:String(item.name||pending.itemName||'Предмет'),itemConsumed:consume,manualResolution:true,ts:stamp};room.updatedAt=stamp;return room;
        }).then(function(result){
          if(!result||!result.committed){var messages={'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Сейчас нет активного боя.','combat-prepared-missing':'Подготовленное применение предмета уже закрыто.','character-missing':'Лист героя недоступен.','inventory-item-missing':'Выбранного предмета больше нет в сумке.','inventory-operation-unavailable':'Обработчик инвентаря недоступен. Обновите страницу.','inventory-operation-failed':'Предмет изменился. Проверьте сумку и повторите решение.'};throw roomError(messages[abortCode]||'Не удалось применить предмет.',abortCode||'combat-prepared-missing');}
          return refreshRoom(session.code).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){if(error&&['master-only','room-not-found','combat-missing','combat-prepared-missing','character-missing','inventory-item-missing','inventory-operation-unavailable','inventory-operation-failed'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    cancelPreparedReaction: function (participantKey) {
      participantKey=String(participantKey||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();if(!session)throw roomError('Сначала войдите в комнату.','room-required');
        if(session.role!=='master')throw roomError('Отменять подготовленные действия может только мастер.','master-only');
        var abortCode='';
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}
          if(room.masterUid!==user.uid){abortCode='master-only';return;}
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!combat||!combat.active||!order.length){abortCode='combat-missing';return;}
          var index=participantKey?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):Number(combat.turnIndex)||0;
          if(index<0||!order[index]){abortCode='combat-participant-missing';return;}
          var entry=Object.assign({},order[index]),prepared=entry.preparedReaction;
          if(!prepared||!prepared.text){abortCode='combat-reaction-missing';return;}
          entry.preparedReaction=null;order[index]=entry;
          var stamp=now();room.combat.order=order;room.combat.updatedAt=stamp;
          room.combatEvent={id:'combat-prepare-cancel-'+stamp,kind:'combat-prepare-cancelled',name:entry.name||'Участник',portrait:entry.portrait||'',text:'Мастер отменяет подготовленное действие: «'+prepared.text+'».',actionType:'free',actorKey:entry.key||'',preparedReaction:prepared,manualResolution:true,ts:stamp};
          room.updatedAt=stamp;return room;
        }).then(function(result){
          if(!result||!result.committed){
            var messages={'room-not-found':'Комната больше недоступна.','master-only':'Эта комната принадлежит другому мастеру.','combat-missing':'Сейчас нет активного боя.','combat-participant-missing':'Участник боя не найден.','combat-reaction-missing':'Подготовленного действия уже нет.'};
            throw roomError(messages[abortCode]||'Не удалось отменить подготовку.',abortCode||'combat-reaction-missing');
          }
          return refreshRoom(session.code).then(function(){return api.getSnapshot();});
        });
      }).catch(function(error){
        if(error&&['room-required','room-not-found','master-only','combat-missing','combat-participant-missing','combat-reaction-missing'].indexOf(error.code)>=0)throw error;
        throw friendlyFirebaseError(error);
      });
    },

    rollCombatConcentrationCheck: function (requestId, simulatedPlayerUid) {
      requestId=String(requestId||'').slice(0,180);simulatedPlayerUid=String(simulatedPlayerUid||'').slice(0,128);
      return ensureReady().then(function(user){
        var session=readSession();if(!session||(session.role!=='player'&&session.role!=='master'))throw roomError('Спасбросок концентрации выполняет владелец героя.','player-only',null,'Ряткидок концентрації виконує власник героя.');var requestUid=session.role==='master'?simulatedPlayerUid:user.uid;if(!requestUid)throw roomError('Выберите игрока для симуляции.','player-only');var abortCode='',stamp=now();
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abortCode='room-not-found';return;}
          if(session.role==='master'&&room.masterUid!==user.uid){abortCode='master-only';return;}
          var member=room.members&&room.members[requestUid],check=member&&member.concentrationCheck,combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];
          if(!member||!check||check.id!==requestId||check.status!=='roll-requested'){abortCode='request-missing';return;}
          var targetIndex=order.findIndex(function(entry){return entry&&String(entry.key||'')===String(check.targetKey||'');}),target=targetIndex>=0?combatEntryWithRoomStatuses(room,Object.assign({},order[targetIndex])):null;
          if(!target||!target.concentration||String(target.concentration.sourceId||'')!==String(check.sourceId||'')){abortCode='combat-concentration-missing';return;}
          var natural=rollDie(20),modifier=combatStat(target,'con'),itemRolls=[],itemBonus=0,itemBonusDice=[],usageCursor=member.character&&member.character.abilityUsage||{};
          (check.bonusDice||[]).forEach(function(item){
            if(item&&item.resourceKey&&Number(item.charges)>0){var mutation=applyAbilityUsageDomainOperation(usageCursor,item.resourceKey,{delta:1,max:item.charges,preserveExistingMax:false,scopeKey:item.scopeKey||combatBattleScopeKey(combat),scopeKind:item.frequency,resetWhenScopeChanges:item.frequency==='combat',updatedAt:stamp,updatedBy:user.uid});if(!mutation||mutation.used-mutation.previousUsed<1)return;usageCursor=mutation.usage;}
            var rolled=rollFormula(item.formula,false),sideMatch=String(item.formula||'').match(/d(4|6|8|10|12|20|100)/i),sides=Number(sideMatch&&sideMatch[1])||4;itemBonus+=Number(rolled.total)||0;itemRolls=itemRolls.concat(rolled.rolls||[]);itemBonusDice.push({id:String(item.id||''),sourceName:String(item.sourceName||'Предмет'),formula:String(item.formula||''),sides:sides,rolls:(rolled.rolls||[]).slice(),total:Number(rolled.total)||0});
          });
          if(member.character)member.character.abilityUsage=usageCursor;
          var total=natural+modifier+itemBonus,success=natural===20||(natural!==1&&total>=Number(check.dc||10)),touched=[];
          if(!success){var broken=breakConcentrationSource(room,order,check.sourceId);order=broken.order;touched=broken.touched;syncConcentrationBreakRoom(room,order,touched);}
          check=Object.assign({},check,{status:'resolved',roll:natural,rolls:[natural],modifier:modifier,itemBonus:itemBonus,itemBonusRolls:itemRolls,itemBonusDice:itemBonusDice,total:total,success:success,resolvedAt:stamp,rolledBy:user.uid});member.concentrationCheck=check;combat.order=order;combat.updatedAt=stamp;
          room.combatEvent={id:'combat-concentration-check-'+requestId,kind:success?'combat-save-success':'combat-save-fail',name:target.name||'Участник',portrait:target.portrait||'',text:'Концентрация «'+String(check.abilityName||'заклинание')+'»: d20 '+natural+(modifier?' '+(modifier>0?'+ ':'− ')+Math.abs(modifier):'')+(itemBonus?' + предмет '+itemBonus:'')+' = '+total+' против DC '+check.dc+' — '+(success?'сохранена':'потеряна')+'.',textUk:'Концентрація «'+String(check.abilityName||'закляття')+'»: d20 '+natural+(modifier?' '+(modifier>0?'+ ':'− ')+Math.abs(modifier):'')+(itemBonus?' + предмет '+itemBonus:'')+' = '+total+' проти СК '+check.dc+' — '+(success?'збережена':'втрачена')+'.',saveRoll:natural,modifier:modifier,itemBonus:itemBonus,itemBonusRolls:itemRolls,itemBonusDice:itemBonusDice,total:total,dc:check.dc,success:success,targetKey:target.key,concentrationSourceId:check.sourceId,ts:stamp,revealAt:stamp+2600};room.updatedAt=stamp;return room;
        }).then(function(result){if(!result||!result.committed){if(abortCode==='room-not-found')throw roomError('Комната больше недоступна.','room-not-found');if(abortCode==='master-only')throw roomError('Эта комната принадлежит другому мастеру.','master-only');if(abortCode==='combat-concentration-missing')throw roomError('Концентрация уже прекращена.','combat-concentration-missing',null,'Концентрацію вже припинено.');throw roomError('Этот спасбросок концентрации уже выполнен.','request-missing',null,'Цей ряткидок концентрації вже виконано.');}currentRoom=result.snapshot.val();emit();return api.getSnapshot();});
      }).catch(function(error){if(error&&['player-only','master-only','room-not-found','request-missing','combat-concentration-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    stopCombatConcentration: function (participantKey) {
      participantKey=String(participantKey||'').slice(0,160);
      return ensureReady().then(function(user){
        var session=readSession();if(!session)throw roomError('Сначала войдите в комнату.','room-required');
        return readRoom(session.code).then(function(room){
          if(!room)throw roomError('Комната больше недоступна.','room-not-found');
          var combat=room.combat,order=combat&&Array.isArray(combat.order)?combat.order.slice():[];if(!combat||!combat.active)throw roomError('Сейчас нет активного боя.','combat-missing');
          var actorIndex=session.role==='master'?order.findIndex(function(entry){return entry&&entry.key===participantKey;}):order.findIndex(function(entry){return entry&&entry.uid===user.uid;});
          if(actorIndex<0)throw roomError('Участник боя не найден.','combat-participant-missing');var actor=order[actorIndex],source=actor&&actor.concentration&&actor.concentration.sourceId;if(!source)throw roomError('Участник ничего не поддерживает.','combat-concentration-missing');
          var updates={},touched=[];order=order.map(function(entry,index){entry=Object.assign({},entry);var effects=Array.isArray(entry.statusEffects)?entry.statusEffects:[],removed=effects.filter(function(effect){return effect&&String(effect.sourceId||'')===String(source);});if(!removed.length)return entry;entry.statusEffects=effects.filter(function(effect){return !effect||String(effect.sourceId||'')!==String(source);});var activeKeys=entry.statusEffects.map(function(effect){return effect&&(effect.statusKey||effect.key)||'';});entry.statuses=combatStatusKeys(entry).filter(function(key){return !removed.some(function(effect){return (effect.statusKey||effect.key)===key;})||activeKeys.indexOf(key)>=0;});touched.push(index);return entry;});
          var concentrationName=actor&&actor.concentration&&actor.concentration.name||'эффекте';order[actorIndex].concentration=null;touched.forEach(function(index){var entry=order[index];if(entry.uid){updates['members/'+entry.uid+'/character/statuses']=entry.statuses||[];updates['members/'+entry.uid+'/character/statusEffects']=entry.statusEffects||[];}if(entry.tokenId){(room.scene&&Array.isArray(room.scene.tokens)?room.scene.tokens:[]).forEach(function(token,tokenIndex){if(token&&String(token.id)===String(entry.tokenId)){updates['scene/tokens/'+tokenIndex+'/statuses']=entry.statuses||[];updates['scene/tokens/'+tokenIndex+'/statusEffects']=entry.statusEffects||[];}});Object.keys(room.zones||{}).forEach(function(zoneId){var tokens=room.zones[zoneId]&&room.zones[zoneId].tokens||[];tokens.forEach(function(token,tokenIndex){if(token&&String(token.id)===String(entry.tokenId)){updates['zones/'+zoneId+'/tokens/'+tokenIndex+'/statuses']=entry.statuses||[];updates['zones/'+zoneId+'/tokens/'+tokenIndex+'/statusEffects']=entry.statusEffects||[];}});});}});
          var stamp=now(),eventId='combat-concentration-'+stamp+'-'+Math.random();updates['combat/order']=order;updates['combat/updatedAt']=stamp;updates.combatEvent={id:eventId,kind:'combat-ability',name:actor.name||'Участник',portrait:actor.portrait||'',text:'Прекращает концентрацию на «'+concentrationName+'».',ts:stamp};updates.updatedAt=stamp;
          return firebase.update(roomRef(session.code),updates).then(function(){return refreshRoom(session.code).then(function(){return api.getSnapshot();});});
        });
      }).catch(function(error){if(error&&['room-required','room-not-found','combat-missing','combat-participant-missing','combat-concentration-missing'].indexOf(error.code)>=0)throw error;throw friendlyFirebaseError(error);});
    },

    endCombat: function () {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Завершить бой может только мастер.', 'master-only');
        var stamp=now(),abort='';
        return firebase.runTransaction(roomRef(session.code),function(room){
          if(!room){abort='room-not-found';return;}
          if(room.masterUid!==user.uid){abort='master-only';return;}
          persistCombatOutcomeBeforeEnd(room,stamp,user.uid);
          room.combat=null;room.combatEvent={id:'combat-end-'+stamp,kind:'combat',name:'Мир Зарготы',text:'Бой завершён.',ts:stamp};room.updatedAt=stamp;
          return room;
        }).then(function(result){
          if(!result||!result.committed)throw roomError(abort==='master-only'?'Эта комната принадлежит другому мастеру.':'Комната больше недоступна.',abort||'room-not-found');
          return refreshRoom(session.code).then(function(){return api.getSnapshot();});
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    resetExploration: function () {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Сбрасывать исследование может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var updates = { exploredRegions: null, updatedAt: now() };
          Object.keys(room.members || {}).forEach(function (uid) { updates['members/' + uid + '/exploredRegions'] = null; });
          return firebase.update(roomRef(session.code), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    publishMeasurement: function (measurement) {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        var room = currentRoom;
        if (!room || !room.members || !room.members[user.uid]) throw roomError('Комната больше недоступна.', 'room-not-found');
        var target = firebase.ref(db, 'rooms/' + session.code + '/liveMeasurements/' + user.uid);
        if (!measurement) return firebase.set(target, null).then(function () { return api.getSnapshot(); });
        var member = room.members[user.uid] || {};
        var payload = {
          uid: user.uid,
          name: String(member.character && member.character.name || member.name || (session.role === 'master' ? 'Гейм-мастер' : 'Игрок')).slice(0, 80),
          tool: ['ruler','line','circle','cone'].indexOf(measurement.tool) >= 0 ? measurement.tool : 'ruler',
          sx: Math.max(0, Math.min(100, Number(measurement.sx) || 0)),
          sy: Math.max(0, Math.min(100, Number(measurement.sy) || 0)),
          ex: Math.max(0, Math.min(100, Number(measurement.ex) || 0)),
          ey: Math.max(0, Math.min(100, Number(measurement.ey) || 0)),
          updatedAt: now()
        };
        return firebase.set(target, payload).then(function () { return api.getSnapshot(); });
      }).catch(function (error) {
        if (error && ['room-required','room-not-found'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    sendChat: function (text, kind, speakerUid) {
      text = String(text || '').trim().slice(0, 500);
      if (!text) return Promise.resolve(api.getSnapshot());
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session) throw roomError('Сначала войдите в комнату.', 'room-required');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          var member = room.members && room.members[user.uid];
          if (!member) throw roomError('Участник не найден.', 'member-missing');
          var isWorld = session.role === 'master' && kind === 'world';
          var isAction = kind === 'action';
          var speaker = session.role === 'master' && speakerUid && room.members && room.members[speakerUid] || member;
          var id = 'msg-' + now() + '-' + Math.random().toString(36).slice(2, 6);
          var payload = {
            id: id, uid: user.uid, kind: isWorld ? 'world' : (isAction ? 'action' : (session.role === 'master' && !speakerUid ? 'gm' : 'chat')),
            name: isWorld ? 'Мир Зарготы' : (speaker.character && speaker.character.name || speaker.name || 'Игрок'),
            portrait: isWorld ? '' : (speaker.character && speaker.character.portrait || ''),
            text: text, ts: now()
          };
          var updates = {}; updates['messages/' + id] = payload;
          var old = Object.keys(member.messages || {}).map(function (key) { return member.messages[key]; }).filter(Boolean).sort(function (a,b) { return Number(a.ts)-Number(b.ts); });
          while (old.length >= 50) { updates['messages/' + old.shift().id] = null; }
          return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['room-required','room-not-found','member-missing'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    // Бросок хранится в записи участника: так игрок может публиковать его по существующим правилам доступа.
    announceRoll: function (text, speakerUid) {
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || !firebase || !db) return null;
        var member = currentRoom && currentRoom.members && currentRoom.members[user.uid];
        var speaker = session.role === 'master' && speakerUid && currentRoom && currentRoom.members && currentRoom.members[speakerUid] || member;
        return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), {
          lastRoll: { ts: now(), uid: user.uid, name: speaker && speaker.character && speaker.character.name || speaker && speaker.name || 'Игрок', text: String(text || '').slice(0, 140) }
        }).catch(function () { return null; });
      }).catch(function () { return null; });
    },

    beginRoll: function (sides, speakerUid, value, total, outcome, statLabel, clientRollId, options) {
      options = options || {};
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || !firebase || !db) return null;
        var member = currentRoom && currentRoom.members && currentRoom.members[user.uid];
        var speaker = session.role === 'master' && speakerUid && currentRoom && currentRoom.members && currentRoom.members[speakerUid] || member;
        var activeRoll = {
          id: String(clientRollId || ('roll-' + now() + '-' + Math.random().toString(36).slice(2, 6))).slice(0,120),
          ts: now(),
          duration: 1100,
          sides: Math.max(2, Math.min(100, Number(sides) || 20)),
          value: Math.max(1, Number(value) || 1),
          total: Number(total == null ? value : total) || 0,
          outcome: outcome === 'critical-success' || outcome === 'critical-fail' ? outcome : '',
          statLabel: String(statLabel || '').slice(0, 30),
          speakerUid: speaker && speaker.uid || user.uid,
          speakerTokenId: String(options.speakerTokenId || '').slice(0, 128),
          scoreKind: String(options.scoreKind || '').toLowerCase() === 'damage' || String(statLabel || '').trim().toLowerCase() === 'урон' ? 'damage' : 'normal',
          resultSound: ['success','fail','critical-success','critical-fail','silent'].indexOf(String(options.resultSound || '').toLowerCase()) >= 0 ? String(options.resultSound).toLowerCase() : (outcome === 'critical-success' || outcome === 'critical-fail' ? outcome : 'normal'),
          revealResult: options.revealResult !== false,
          name: String(options.name || speaker && speaker.character && speaker.character.name || speaker && speaker.name || 'Игрок').slice(0, 120)
        };
        if (member) { member.activeRoll = activeRoll; emit(); }
        try { window.dispatchEvent(new CustomEvent('zg-local-roll',{detail:{ownerUid:user.uid,roll:activeRoll}})); } catch(e) {}
        return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), {
          activeRoll: activeRoll
        }).catch(function () { return null; });
      }).catch(function () { return null; });
    },

    beginRollBatch: function (rolls, speakerUid, clientRollId, options) {
      options = options || {};
      rolls = (Array.isArray(rolls) ? rolls : []).slice(0, 12).map(function (roll) {
        var sides = Math.max(2, Math.min(100, Number(roll && roll.sides) || 20));
        var value = Math.max(1, Math.min(sides, Number(roll && roll.value) || 1));
        return {
          sides: sides, value: value, total: Number(roll && roll.total == null ? value : roll.total) || 0,
          outcome: roll && (roll.outcome === 'critical-success' || roll.outcome === 'critical-fail') ? roll.outcome : '',
          statLabel: String(roll && roll.statLabel || '').slice(0, 30),
          kept: roll && typeof roll.kept === 'boolean' ? roll.kept : null,
          rollMode: roll && (roll.rollMode === 'advantage' || roll.rollMode === 'disadvantage') ? roll.rollMode : ''
        };
      });
      if (!rolls.length) return Promise.resolve(api.getSnapshot());
      var decisiveRolls=rolls.filter(function(roll){return roll&&roll.kept!==false;}),decisiveRoll=decisiveRolls.length===1?decisiveRolls[0]:(rolls.length===1?rolls[0]:null),inferredResultSound=decisiveRoll&&(decisiveRoll.outcome==='critical-success'||decisiveRoll.outcome==='critical-fail')?decisiveRoll.outcome:'normal',inferredScoreKind=rolls.some(function(roll){return String(roll&&roll.statLabel||'').trim().toLowerCase()==='урон';})?'damage':'normal';
      return ensureReady().then(function (user) {
        var session = readSession(); if (!session || !firebase || !db) return null;
        var member = currentRoom && currentRoom.members && currentRoom.members[user.uid];
        var speaker = session.role === 'master' && speakerUid && currentRoom && currentRoom.members && currentRoom.members[speakerUid] || member;
        var activeRoll = { id:String(clientRollId||('roll-'+now()+'-'+Math.random().toString(36).slice(2,6))).slice(0,120), ts:now(), duration:1250, rolls:rolls,
          speakerUid:speaker && speaker.uid || user.uid, speakerTokenId:String(options.speakerTokenId||'').slice(0,128), scoreKind:String(options.scoreKind||'').toLowerCase()==='damage'?'damage':inferredScoreKind, resultSound:['success','fail','critical-success','critical-fail','silent'].indexOf(String(options.resultSound||'').toLowerCase())>=0?String(options.resultSound).toLowerCase():inferredResultSound, revealResult:options.revealResult!==false,
          name:String(options.name||speaker && speaker.character && speaker.character.name||speaker && speaker.name||'Игрок').slice(0,120) };
        if (member) { member.activeRoll = activeRoll; emit(); }
        try { window.dispatchEvent(new CustomEvent('zg-local-roll',{detail:{ownerUid:user.uid,roll:activeRoll}})); } catch(e) {}
        return firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), {
          activeRoll: activeRoll
        }).catch(function () { return null; });
      }).catch(function () { return null; });
    },

    // Назначить участникам текущую зону rooms/{code}/members/{uid}/zone
    sendToZone: function (zoneId, uids) {
      zoneId = String(zoneId || '');
      uids = Array.isArray(uids) ? uids : [];
      return ensureReady().then(function (user) {
        var session = readSession();
        if (!session || session.role !== 'master') throw roomError('Перемещать игроков может только мастер.', 'master-only');
        return readRoom(session.code).then(function (room) {
          if (!room) throw roomError('Комната больше недоступна.', 'room-not-found');
          if (room.masterUid !== user.uid) throw roomError('Эта комната принадлежит другому мастеру.', 'master-only');
          var updates = {};
          uids.forEach(function (uid) { if (uid) updates['members/' + uid + '/zone'] = zoneId; });
          if (!Object.keys(updates).length) return api.getSnapshot();
          return firebase.update(roomRef(session.code), updates).then(function () {
            return refreshRoom(session.code).then(function () { return api.getSnapshot(); });
          });
        });
      }).catch(function (error) {
        if (error && ['master-only','room-not-found'].indexOf(error.code) >= 0) throw error;
        throw friendlyFirebaseError(error);
      });
    },

    leaveRoom: function () {
      if (leaveRoomPromise) return leaveRoomPromise;
      leaveRoomPromise = ensureReady().then(function (user) {
        var session = readSession();
        if (!session) return;
        if (!tabCanWrite()) {
          return clearPresenceDisconnectHandles().then(function () {
            characterEntryUpload=null;
            characterInboundSession=null;
            saveSession(null);
            stopWatchingRoom();
            tabWasSecondary=false;
            emit();
            return api.getSnapshot();
          });
        }
        var finalPull = Promise.resolve();
        if (session.role === 'player') {
          var memberRef = firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid);
          finalPull = firebase.get(memberRef).then(function (snapshot) {
            if (!snapshot.exists()) throw roomError('Участник комнаты больше не найден. Локальный лист не изменён.', 'player-not-found');
            var member = snapshot.val(), roomCharacter = member && member.character;
            if (!roomCharacter) return;
            var expectedId = String(member.characterId || ''), actualId = String(roomCharacter.id || '');
            var expectedKey = String(member.campaignKey || ''), actualKey = campaignKeyFor(roomCharacter);
            if ((expectedId && actualId !== expectedId) || (expectedKey && actualKey && actualKey !== expectedKey)) {
              throw roomError('Итоговый лист комнаты относится к другому герою. Выход остановлен, локальные данные сохранены.', 'character-mismatch');
            }
            setCharacterSync('sending', roomCharacter, 'room→local', 'exit');
            appendSyncEvent(roomCharacter, 'room→local', 'exit', 'pulling');
            emit();
            if (typeof w.zgPersistFinalSessionCharacter !== 'function') {
              throw roomError('Локальное хранилище героя недоступно. Выход остановлен.', 'storage-missing');
            }
            if (!tabCanWrite()) throw roomError('Управление передано другой вкладке. Выход из этой копии остановлен без изменения локального героя.', 'tab-read-only');
            return Promise.resolve(w.zgPersistFinalSessionCharacter(roomCharacter, member)).then(function () {
              clearCharacterOutbox(session, member.characterId);
              setCharacterSync('synced', roomCharacter, 'room→local', 'exit');
              appendSyncEvent(roomCharacter, 'room→local', 'exit', 'saved');
            });
          });
        }
        return finalPull.then(function () {
          var secondary = !tabCanWrite();
          return clearPresenceDisconnectHandles().then(function () {
            var operation;
            if (secondary) {
              operation = Promise.resolve();
            } else if (session.role === 'master') {
              operation = firebase.remove(privateDeliveriesRoomRef(session.code)).catch(function(){return null;}).then(function(){
                return firebase.remove(roomRef(session.code));
              });
            } else if (session.role === 'pending' && session.playerCode) {
              operation = firebase.remove(firebase.ref(db, 'rooms/' + session.code + '/pending/' + session.playerCode));
            } else {
              operation = firebase.update(firebase.ref(db, 'rooms/' + session.code + '/members/' + user.uid), {
                online: false,
                lastSeen: firebase.serverTimestamp()
              });
            }
            return operation.then(function () {
              characterEntryUpload=null;
              characterInboundSession=null;
              saveSession(null);
              stopWatchingRoom();
              tabWasSecondary=false;
              emit();
            });
          });
        });
      }).catch(function (error) {
        var session = readSession();
        var member = currentRoom && session && currentRoom.members && currentRoom.members[session.uid];
        var character = member && member.character;
        setCharacterSync(connected ? 'conflict' : 'offline', character, 'room→local', 'exit', error);
        appendSyncEvent(character, 'room→local', 'exit', 'error', error);
        if (session && tabCanWrite()) setPresence(session);
        emit();
        throw error;
      }).then(function (result) {
        leaveRoomPromise = null;
        return result;
      }, function (error) {
        leaveRoomPromise = null;
        throw error;
      });
      return leaveRoomPromise;
    },

    leaveRoomWithLocalCopy: function () {
      var session = readSession();
      if (!session) return Promise.resolve(api.getSnapshot());
      if (!tabCanWrite()) {
        clearPresenceDisconnectHandles();
        characterEntryUpload = null;
        characterInboundSession = null;
        saveSession(null);
        stopWatchingRoom();
        tabWasSecondary = false;
        emit();
        return Promise.resolve(api.getSnapshot());
      }
      if (session.role === 'master') {
        return Promise.reject(roomError('Гейм-мастер не может завершить общую комнату только локально.', 'master-local-exit-forbidden'));
      }
      var member = currentRoom && currentRoom.members && currentRoom.members[session.uid];
      var character = member && member.character;
      if (member && member.characterId != null) clearCharacterOutbox(session, member.characterId);
      appendSyncEvent(character, 'room→local', 'exit', 'local-copy');
      setCharacterSync('local', character, 'room→local', 'exit');
      if (firebase && db && auth && auth.currentUser && connected && tabCanWrite()) {
        var target = session.role === 'pending' && session.playerCode
          ? firebase.ref(db, 'rooms/' + session.code + '/pending/' + session.playerCode)
          : firebase.ref(db, 'rooms/' + session.code + '/members/' + auth.currentUser.uid);
        var bestEffort = session.role === 'pending'
          ? firebase.remove(target)
          : firebase.update(target, { online:false, lastSeen:firebase.serverTimestamp() });
        Promise.resolve(bestEffort).catch(function () {});
      }
      characterEntryUpload = null;
      characterInboundSession = null;
      clearPresenceDisconnectHandles();
      saveSession(null);
      stopWatchingRoom();
      tabWasSecondary = false;
      emit();
      return Promise.resolve(api.getSnapshot());
    },

    takeOverTab: function () {
      return takeOverTab();
    },

    getSnapshot: function () {
      var session = readSession();
      var snapshotRoom = currentRoom;
      if (currentRoom && session && session.role === 'player' && session.uid && Object.keys(currentPrivateDeliveries || {}).length) {
        var snapshotMembers = Object.assign({}, currentRoom.members || {});
        var ownMember = Object.assign({}, snapshotMembers[session.uid] || {});
        ownMember.gmDeliveries = Object.assign({}, ownMember.gmDeliveries || {}, currentPrivateDeliveries);
        snapshotMembers[session.uid] = ownMember;
        snapshotRoom = Object.assign({}, currentRoom, {members:snapshotMembers});
      }
      var member = snapshotRoom && session && snapshotRoom.members ? snapshotRoom.members[session.uid] || null : null;
      return {
        mode: api.mode,
        networkReady: !!(auth && auth.currentUser && !initError),
        online: connected,
        connected: !!currentRoom,
        approved: !!(member && member.role === 'player'),
        session: session,
        room: snapshotRoom,
        campaign: currentCampaign,
        players: membersOf(snapshotRoom, 'player'),
        pending: pendingOf(snapshotRoom),
        tabCoordination: tabCoordinationState(),
        characterSync: cloneCharacterSync(),
        error: initError ? initError.message : ''
      };
    },

    markLocalCharacterSaved: function (character, reason) {
      setCharacterSync(connected ? 'local' : 'offline', character, 'local→room', reason || 'edit');
      appendSyncEvent(character, 'local→room', reason || 'edit', connected ? 'saved-local' : 'saved-offline');
      emit();
      return cloneCharacterSync();
    },

    queueCharacterSync: function (character, reason) {
      return queueCharacterSync(character, reason);
    },

    flushCharacterOutbox: function () {
      return flushCharacterOutbox();
    },

    discardCharacterOutbox: function (characterId) {
      return clearCharacterOutbox(readSession(), characterId);
    },

    flushGameplayOutbox: function () {
      return flushGameplayOutbox();
    },

    markLocalCharacterSaveFailed: function (character, error) {
      setCharacterSync('storage-error', character, 'local', 'edit', error);
      appendSyncEvent(character, 'local', 'edit', 'storage-error', error);
      emit();
      return cloneCharacterSync();
    },

    recordIncomingCharacter: function (character, reason) {
      setCharacterSync('synced', character, 'room→local', reason || 'reconnect');
      appendSyncEvent(character, 'room→local', reason || 'reconnect', 'saved');
      return cloneCharacterSync();
    },

    getSyncDiagnostics: function () {
      var log = [];
      try {
        log = JSON.parse(localStorage.getItem(SYNC_LOG_KEY) || '[]');
        if (!Array.isArray(log)) log = [];
      } catch (e) {}
      return {
        state: cloneCharacterSync(),
        uid: String(auth && auth.currentUser && auth.currentUser.uid || ''),
        session: readSession(),
        online: connected,
        outbox: syncOutbox() ? syncOutbox().diagnostics() : [],
        gameplayOutbox: gameplayOutbox() ? gameplayOutbox().diagnostics() : [],
        conflicts: syncOutbox() && syncOutbox().readConflicts ? syncOutbox().readConflicts() : [],
        performance: performanceSnapshot(),
        events: log.slice(-100)
      };
    },

    getPerformanceDiagnostics: performanceSnapshot,

    isCharacterEntryUpload: function (character) {
      return isCharacterEntryUpload(readSession(), character);
    },

    canApplyIncomingCharacter: function (character) {
      return canApplyIncomingCharacter(readSession(), character);
    },

    subscribe: function (listener) {
      if (typeof listener !== 'function') return function () {};
      if (listeners.indexOf(listener) >= 0) networkPerformance.duplicateListenerAdds++;
      listeners.push(listener);
      networkPerformance.maxApiListeners=Math.max(networkPerformance.maxApiListeners,listeners.length);
      listener(api.getSnapshot());
      return function () {
        listeners = listeners.filter(function (item) { return item !== listener; });
      };
    },

    normalizeCode: normalizeRoomCode,
    normalizePlayerCode: normalizePlayerCode
  };

  initTabCoordination();

  var ready = Promise.all([
    import('https://www.gstatic.com/firebasejs/' + FIREBASE_VERSION + '/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/' + FIREBASE_VERSION + '/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/' + FIREBASE_VERSION + '/firebase-database.js')
  ]).then(function (modules) {
    var appModule = modules[0], authModule = modules[1], databaseModule = modules[2];
    var app = appModule.initializeApp(FIREBASE_CONFIG);
    auth = authModule.getAuth(app);
    db = databaseModule.getDatabase(app);
    if(localFirebaseEmulatorEnabled()){
      authModule.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      databaseModule.connectDatabaseEmulator(db,'127.0.0.1',9000);
      api.mode='firebase-emulator';
    }
    firebase = {
      ref: databaseModule.ref,
      get: databaseModule.get,
      set: trackedFirebaseWrite('set', databaseModule.set),
      update: trackedFirebaseWrite('update', databaseModule.update),
      // Firebase вычисляет итоговое значение транзакции внутри SDK и может
      // повторно вызывать callback, поэтому считаем вызов, но не выдумываем байты.
      runTransaction: trackedFirebaseWrite('transaction', databaseModule.runTransaction, -1),
      increment: databaseModule.increment,
      remove: trackedFirebaseWrite('remove', databaseModule.remove, -1),
      onValue: databaseModule.onValue,
      onDisconnect: databaseModule.onDisconnect,
      serverTimestamp: databaseModule.serverTimestamp
    };
    try { localStorage.removeItem(SESSION_KEY); } catch(e) {}
    return authModule.setPersistence(auth, authModule.browserLocalPersistence).then(function () {
      if (auth.currentUser) return auth.currentUser;
      return authModule.signInAnonymously(auth).then(function (credential) { return credential.user; });
    }).then(function (user) {
      networkPerformance.connectionSubscriptions++;
      firebase.onValue(firebase.ref(db, '.info/connected'), function (snapshot) {
        connected = snapshot.val() === true;
        if (connected) {
          setPresence(readSession());
          flushCharacterOutbox();
          flushGameplayOutbox();
        }
        emit();
      });
      var session = readSession();
      if (session) {
        session.uid = user.uid;
        saveSession(session);
        watchRoom(session.code);
        setPresence(session);
      }
      emit();
      return user;
    });
  }).catch(function (error) {
    console.error('Zargota Firebase init:', error);
    initError = roomError('Не удалось подключить Firebase. Проверьте интернет и обновите страницу.', 'firebase-init', error);
    emit();
    return null;
  });

  w.ZargotaRooms = api;
})(window);
