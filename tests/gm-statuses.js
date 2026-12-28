// Run with: node tests/gm-statuses.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const Module = require('module');
const path = require('path');
const coffee = require('coffee-script');
require('coffee-script/register');
global.Config = require('../config.default/app.coffee');

// Exercise the real GM form and command handlers without a room or database.
const filename = require.resolve('../server/rpc/game/game.coffee');
const harness = new Module(filename, module);
harness.filename = filename;
harness.paths = Module._nodeModulePaths(path.dirname(filename));
harness._compile(coffee.compile(fs.readFileSync(filename, 'utf8') +
  '\nnotices = []\nsplashlog = (id, game, log)-> notices.push(log) if log.gmRoleNotice\n' +
  'module.exports = {Game, Player, Chemical, complexes, makejobinfo, notices}\n'), filename);
const {Game, Player, Chemical, complexes, makejobinfo, notices} = harness.exports;
const game = new Game();
game.i18n = {t: key => key};
game.save = game.splashjobinfo = game.splashGMJobInfo = () => {};
game.rule = {};
game.day = 2;
game.phase = 'night';
game.gm = 'gm';
game.werewolf_target_remain = 1;

function add(type, id) {
  const player = Player.factory(type, game);
  player.setProfile({id, realid: id, name: id});
  game.participants.push(player);
  if (type !== 'GameMaster') game.players.push(player);
  return player;
}
const gm = add('GameMaster', 'gm');
add('Werewolf', 'wolf');
add('Human', 'alice');
add('Human', 'bob');
game.runSunset();

function panel() {
  return gm.getOpenForms(game)[0].data;
}
function tree(id) {
  return panel().players.find(p => p.id === id).role;
}
function layers(id, type) {
  const matches = [];
  for (let node = tree(id); node.main; node = node.main) {
    if (node.type === type) matches.push(node);
  }
  return matches;
}
function command(target, commandname, fields = {}) {
  const query = {
    advanced: 'yes', target, commandname, structure: JSON.stringify(tree(target)), ...fields,
  };
  assert(gm.checkJobValidity(game, query), commandname);
  return gm.job(game, target, query);
}
function apply(target, commandname, fields) {
  const error = command(target, commandname, fields);
  assert.strictEqual(error, null, `${commandname} ${fields?.status || target}: ${error}`);
}
function remove(target, layerId) {
  apply(target, 'removeLayer', {layerId});
}
function rejectStatus(target, status, fields = {}) {
  const before = panel().players;
  assert(command(target, 'addStatus', {status, ...fields}), status);
  assert.deepStrictEqual(panel().players, before, status);
}

const original = tree('wolf');
assert(panel().statuses.includes('Counseled'));
assert(!panel().roles.includes('Counseled'));
apply('wolf', 'addStatus', {status: 'Counseled'});
const counseled = tree('wolf');
assert(!gm.checkJobValidity(game, {
  commandname: 'removeLayer', target: 'wolf', layerId: counseled.id,
}));
assert.strictEqual(game.getPlayer('wolf').getTeam(), 'Human');
assert(game.getPlayer('wolf').isWinner(game, 'Human'));
assert.strictEqual(game.getPlayer('wolf').werewolfCount(), 1);
assert(game.getPlayer('wolf').getOpenForms(game).some(f => f.type === '_Werewolf'));

// Remove one of two identical abilities, leaving its sibling's pending choice intact.
apply('wolf', 'stackRole', {role: 'Vampire'});
const first = layers('wolf', 'Complex')[0];
apply('wolf', 'stackRole', {role: 'Vampire'});
const second = layers('wolf', 'Complex').find(n => n.id !== first.id);
const ability = game.getPlayer('wolf').accessByObjid(second.sub.id);
assert.strictEqual(ability.job(game, 'alice'), null);
remove('wolf', first.id);
assert.deepStrictEqual(layers('wolf', 'Complex').map(n => n.id), [second.id]);
assert.strictEqual(game.getPlayer('wolf').accessByObjid(second.sub.id).target, 'alice');
assert(!game.getPlayer('wolf').accessByObjid(first.sub.id));
remove('wolf', second.id);
assert.deepStrictEqual(tree('wolf'), counseled);

// A stale panel, an unrelated player's layer and the main role cannot be removed.
apply('wolf', 'addStatus', {status: 'Authority'});
const firstAuthority = tree('wolf');
apply('wolf', 'addStatus', {status: 'Authority'});
const secondAuthority = tree('wolf');
apply('alice', 'addStatus', {status: 'Decider'});
assert(command('wolf', 'removeLayer', {
  layerId: firstAuthority.id, structure: JSON.stringify(firstAuthority),
}));
assert(command('wolf', 'removeLayer', {layerId: tree('alice').id}));
assert(command('wolf', 'removeLayer', {layerId: original.id}));
assert.deepStrictEqual(tree('wolf'), secondAuthority);
remove('wolf', firstAuthority.id);
assert.deepStrictEqual(layers('wolf', 'Authority').map(n => n.id), [secondAuthority.id]);
remove('wolf', secondAuthority.id);

// Unpair only the selected relation. Neither side should lose unrelated layers.
const alice = tree('alice');
apply('wolf', 'addStatus', {
  status: 'Friend', partner: 'alice', partnerStructure: JSON.stringify(alice),
});
const pair = tree('wolf');
assert.strictEqual(pair.partner, 'alice');
assert.strictEqual(tree('alice').partner, 'wolf');
apply('wolf', 'addStatus', {
  status: 'Friend', partner: 'bob', partnerStructure: JSON.stringify(tree('bob')),
});
const otherPair = tree('wolf');
remove('wolf', pair.id);
assert.deepStrictEqual(tree('alice'), alice);
assert.deepStrictEqual(layers('wolf', 'Friend').map(n => n.id), [otherPair.id]);
assert.strictEqual(tree('bob').type, 'Friend');
remove('wolf', otherPair.id);
assert.deepStrictEqual(tree('wolf'), counseled);

// Select the older ward by ID, then remove the remaining ward with the old control.
apply('wolf', 'grantProtection');
const protectedOnce = tree('wolf');
assert(panel().statuses.includes('HolyProtected'));
apply('wolf', 'addStatus', {status: 'HolyProtected'});
assert.strictEqual(game.getPlayer('wolf').cmplFlag, gm.id);
const protectedTwice = tree('wolf');
remove('wolf', protectedOnce.id);
assert.deepStrictEqual(layers('wolf', 'HolyProtected').map(n => n.id), [protectedTwice.id]);
apply('wolf', 'removeProtection');
assert.deepStrictEqual(tree('wolf'), counseled);
remove('wolf', counseled.id);
assert.deepStrictEqual(tree('wolf'), original);
assert.strictEqual(game.getPlayer('wolf').getTeam(), 'Werewolf');

// A chocolate pair has a regular Friend on the giver and a special layer
// on the recipient. Removing it should leave a prior pairing intact.
const giver = add('Patissiere', 'giver');
add('Human', 'recipient');
apply('giver', 'addStatus', {
  status: 'Friend', partner: 'recipient', partnerStructure: JSON.stringify(tree('recipient')),
});
const previousPair = tree('recipient');
giver.setTarget('recipient');
giver.midnight(game);
assert.strictEqual(tree('recipient').type, 'GotChocolateTrue');
remove('giver', tree('giver').id);
assert.deepStrictEqual(tree('recipient'), previousPair);
remove('giver', tree('giver').id);
assert.strictEqual(tree('recipient').type, 'Human');

// Chemical is a double main role, even though it also has main and sub fields.
const main = game.getPlayer('bob');
const sub = Player.factory('Guard', game);
main.transProfile(sub);
const chemical = Player.factory(null, game, main, sub, Chemical);
main.transProfile(chemical);
game.setPlayer('bob', chemical);
const doubleRole = tree('bob');
assert.strictEqual(doubleRole.type, 'Chemical');
assert(command('bob', 'removeLayer', {layerId: doubleRole.id}));
assert(command('bob', 'removeLayer', {layerId: doubleRole.sub.id}));
assert.deepStrictEqual(tree('bob'), doubleRole);

// The GM menu and the server must agree. Structural wrappers, role-internal
// effects and the mode-specific spells are not grantable via addStatus.
const excluded = ['Complex', 'Chemical', 'HeroAwakened', 'ShadowBlacked', 'ShadowWhited'];
const allowed = Object.keys(complexes).filter(type =>
  !excluded.includes(type) && !type.startsWith('Majoanti'));
assert.strictEqual(allowed.length, 55);
assert.deepStrictEqual([...panel().statuses].sort(), allowed.sort());
assert.deepStrictEqual(Object.values(panel().statusGroups).flat().sort(), allowed);
for (const type of [...excluded, 'MajoantiBond', 'Vampire', 'UnknownStatus']) {
  rejectStatus('wolf', type);
}

add('Human', 'subject');
add('Human', 'source');
const subject = () => game.getPlayer('subject');
const withSource = partner => ({partner, partnerStructure: JSON.stringify(tree(partner))});
function grant(status, fields = {}) {
  apply('subject', 'addStatus', {status, ...fields});
  let layer = subject();
  // The two concealed wrappers belong below all visible statuses.
  if (status === 'PhantomStolen' || status === 'DeadApostle') {
    while (layer.main.isComplex()) layer = layer.main;
  }
  assert.strictEqual(layer.cmplType, status);
  return layer;
}

// These checks exercise real hooks, including removal at the phase boundary.
assert.strictEqual(grant('Blacked').getFortuneResult(game), 'werewolf');
assert.strictEqual(subject().getPsychicResult(), 'werewolf');
assert.strictEqual(grant('VampireBlooded').getFortuneResult(game), 'vampire');
assert.strictEqual(subject().getPsychicResult(), 'werewolf');
assert.strictEqual(grant('Whited').getPsychicResult(), 'human');
assert.strictEqual(subject().getTeam(), 'Human');
assert.strictEqual(subject().humanCount(), 1);
const persistent = tree('subject');
grant('Muted');
game.phase = 'day';
assert(!makejobinfo(game, subject()).speak.includes('day'));
subject().sunsetAlways(game);
assert.deepStrictEqual(tree('subject'), persistent);
assert(makejobinfo(game, subject()).speak.includes('day'));
game.phase = 'night';
grant('MoonPhilia');
assert.strictEqual(subject().getTeam(), 'Werewolf');
assert(makejobinfo(game, subject()).speak.includes('madcouple'));
assert(subject().isListener(game, {mode: 'madcouple'}));
assert.strictEqual(subject().humanCount(), 1);
remove('subject', tree('subject').id);
assert.deepStrictEqual(tree('subject'), persistent);

const paired = ['Friend', 'FoxMatchmakerFriend', 'GotChocolateTrue', 'Bonds', 'Enemy', 'Interpreted'];
const sourceRoles = {
  LoreleiFamilia: 'Lorelei', KeepedLover: 'BadLady', FanOfIdol: 'Idol',
  LunaticLoved: 'LunaticLover', Fascinated: 'QueenOfNight', WomanAttracted: 'AttractiveWoman',
  GotChocolateFalse: 'Patissiere', GotChocolateTrue: 'Patissiere',
  SacrificeProtected: 'Sacrifice', SnowGuarded: 'SnowLover', TrapGuarded: 'Trapper',
  SamuraiGuarded: 'Samurai', GuardedByPsychic: 'MindPsychic', BombTrapped: 'Bomber',
  HouseKeeped: 'HouseKeeper', FatalStrike: 'Hitokotonushinokami', DivineObstructed: 'ObstructiveMad',
};
for (const role of new Set(Object.values(sourceRoles))) add(role, role);
const matchmaker = add('FoxMatchmaker', 'matchmaker');
const attached = {
  GotChocolateFalse: 'GotChocolate', GotChocolateTrue: 'GotChocolate',
  HooliganMember: 'HooliganAttacker', HooliganGuardComplex: 'HooliganGuard',
};
for (const status of allowed) {
  if (['MagicalGirlKit', 'SpentVotesForGacha', 'StreamerTrial'].includes(status)) continue;
  const pair = paired.includes(status);
  const partner = sourceRoles[status] || (pair ? 'source' : null);
  const before = partner && tree(partner);
  const fields = partner ? withSource(partner) : {};
  if (status === 'FoxMatchmakerFriend') {
    rejectStatus('subject', status, fields);
    rejectStatus('subject', status, {
      ...fields, source: 'alice', sourceStructure: JSON.stringify(tree('alice')),
    });
    fields.source = matchmaker.id;
    fields.sourceStructure = JSON.stringify(tree(matchmaker.id));
    rejectStatus('subject', status, {...fields, sourceStructure: '{}'});
  }
  if (partner) {
    rejectStatus('subject', status);
    rejectStatus('subject', status, {...fields, partnerStructure: '{}'});
    if (sourceRoles[status]) rejectStatus('subject', status, withSource('source'));
  }
  notices.length = 0;
  const granted = grant(status, fields);
  assert.doesNotThrow(() => makejobinfo(game, subject()), status);
  if (status === 'BombTrapped') {
    assert.deepStrictEqual(granted.cmplFlag, {bomber: partner, used: false});
  } else if (partner) {
    assert.strictEqual(granted.cmplFlag, partner, status);
  }
  if (pair) {
    assert.strictEqual(tree(partner).type, status === 'GotChocolateTrue' ? 'Friend' : status);
    assert.strictEqual(game.getPlayer(partner).cmplFlag, 'subject');
  }
  if (status === 'FoxMatchmakerFriend') {
    assert.strictEqual(tree('subject').source, 'matchmaker');
    assert.strictEqual(tree(partner).source, 'matchmaker');
    const restored = Player.unserialize(granted.serialize(), game);
    assert(restored.isWinner(game, 'Fox'));
    matchmaker.setDead(true, 'punish');
    assert(!restored.isWinner(game, 'Fox'));
    matchmaker.setDead(false, null);
  }
  if (status === 'LunaticLoved') {
    assert.strictEqual(game.getPlayer(partner).flag.target, 'subject');
    rejectStatus('source', status, withSource(partner));
  }
  if (['HolyProtected', 'Guarded'].includes(status)) assert.strictEqual(granted.cmplFlag, 'gm');
  if (status === 'HooliganMember') assert.strictEqual(granted.sub.flag, 'unused');
  if (status === 'HooliganGuardComplex') assert.strictEqual(granted.sub.flag, game.day);
  if (attached[status]) assert.strictEqual(granted.sub.type, attached[status], status);
  remove('subject', granted.cmplId);
  if (['DeadApostle', 'PhantomStolen', 'BombTrapped', 'GotChocolateTrue', 'GotChocolateFalse',
    'KeepedLover', 'LunaticLoved', 'Drunk', 'Guarded', 'Blacked', 'OnedayAuthority'].includes(status)) {
    assert(!notices.some(log => [log.to].flat().includes('subject')), status);
  }
  if (status === 'Interpreted') {
    assert.deepStrictEqual(notices.map(log => log.to), ['subject', partner]);
  }
  if (status === 'LunaticLoved') assert(!game.getPlayer(partner).flag.target);
  assert.deepStrictEqual(tree('subject'), persistent, status);
  if (partner) assert.deepStrictEqual(tree(partner), before, status);
}

grant('SnowGuarded', withSource('SnowLover'));
subject().die(game, 'werewolf', 'wolf');
assert(!subject().dead);
assert(game.gamelogs.some(log => log.event === 'snowGJ' && log.id === 'SnowLover'));
assert.deepStrictEqual(tree('subject'), persistent);

// Look up a psychic ward's own source even when covered by another status.
const hime = add('HimeFox', 'hime');
add('Perfidious', 'sacrifice');
add('Cat', 'cat');
apply('cat', 'addStatus', {status: 'GuardedByPsychic', ...withSource('MindPsychic')});
apply('cat', 'addStatus', {status: 'Whited'});
hime.setFlag('sacrifice');
hime.setTarget('cat');
hime.midnight(game, hime.midnightSort);
assert(hime.nekikillBlockedLog && !hime.dead);
assert(game.gamelogs.some(log => log.event === 'nekikill' && log.id === 'MindPsychic'));

// A named guard must have the relevant ability, even when omitting the
// guard entirely is allowed for a GM intervention.
for (const [status, type] of [['Guarded', 'Guard'], ['HolyProtected', 'Priest']]) {
  rejectStatus('subject', status, withSource('source'));
  const provider = add(type, type);
  const layer = grant(status, withSource(provider.id));
  assert.strictEqual(layer.cmplFlag, provider.id);
  remove('subject', layer.cmplId);
}

// Resolve the actual Idol instance, not the player's Human main role.
apply('source', 'stackRole', {role: 'Idol'});
const idolLayer = tree('source');
const secondMain = add('Human', 'double');
const rightIdol = Player.factory('Idol', game);
secondMain.transProfile(rightIdol);
const doubleIdol = Player.factory(null, game, secondMain, rightIdol, Chemical);
secondMain.transProfile(doubleIdol);
game.setPlayer('double', doubleIdol);
for (const id of ['source', 'double']) {
  const player = game.getPlayer(id);
  const idol = player.sub;
  const fan = grant('FanOfIdol', withSource(id));
  assert.deepStrictEqual(idol.flag.fans, ['subject']);
  assert.strictEqual(player.main.flag, null);
  assert.strictEqual(makejobinfo(game, fan).fanof.id, id);
  remove('subject', fan.cmplId);
  assert(!idol.flag?.fans.includes('subject'));
}
remove('source', idolLayer.id);
apply('Idol', 'addStatus', {status: 'PhantomStolen'});
rejectStatus('subject', 'FanOfIdol', withSource('Idol'));
// Stealing the main role does not take away an existing secondary Idol.
apply('source', 'stackRole', {role: 'Idol'});
apply('source', 'addStatus', {status: 'PhantomStolen'});
const fan = grant('FanOfIdol', withSource('source'));
remove('subject', fan.cmplId);

rejectStatus('subject', 'MagicalGirlKit', {role: 'Vampire'});
for (const role of ['Guard', 'Diviner', 'Psychic']) {
  const kit = grant('MagicalGirlKit', {role});
  assert.strictEqual(kit.sub.type, role);
  if (role === 'Guard') assert(kit.getOpenForms(game).some(f => f.objid === kit.sub.objid));
  kit.sunrise(game);
  assert.deepStrictEqual(tree('subject'), persistent);
}
for (const amount of ['', '0', '-1', '1.5', '2x']) {
  rejectStatus('subject', 'SpentVotesForGacha', {amount});
}
const spent = grant('SpentVotesForGacha', {amount: '2'});
assert.strictEqual(spent.cmplFlag, 2);
game.votingbox.votes.push({player: spent, to: game.getPlayer('source'), power: 3});
spent.voteafter(game, 'source');
assert.strictEqual(game.votingbox.getHisVote(spent).power, 1);
game.votingbox.start();
spent.sunsetAlways(game);
assert.deepStrictEqual(tree('subject'), persistent);

rejectStatus('subject', 'StreamerTrial');
const streamer = add('Streamer', 'streamer');
streamer.setFlag('equipped');
add('Listener', 'listener').setFlag('streamer');
apply('streamer', 'addStatus', {status: 'StreamerTrial'});
assert.strictEqual(tree('streamer').type, 'StreamerTrial');
assert.strictEqual(game.getPlayer('streamer').cmplFlag, streamer.objid);
remove('streamer', tree('streamer').id);
assert.strictEqual(tree('streamer').type, 'Streamer');
// A trial added before a secondary Streamer's first sunset must still assign
// listeners, without retiring the Streamer or creating a second trial.
game.phase = 'day';
const newcomer = add('Human', 'newcomer');
apply(newcomer.id, 'stackRole', {role: 'Streamer'});
apply(newcomer.id, 'addStatus', {status: 'StreamerTrial'});
game.phase = 'night';
game.getPlayer(newcomer.id).sunset(game);
assert.strictEqual(layers(newcomer.id, 'StreamerTrial').length, 1);
assert.strictEqual(game.getPlayer(newcomer.id).accessByJobTypeAll('Streamer')[0].flag, 'equipped');
assert(game.players.some(p => p.accessByJobTypeAll('Listener').some(l => l.flag === newcomer.id)));
console.log('GM layer management OK (' + allowed.length + ' statuses)');
// The game module starts a recurring cleanup job on import.
process.exit(0);
