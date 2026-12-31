// Run with: node tests/doomsday-yandere.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const coffee = require('coffee-script');
require('coffee-script/register');
global.Config = require('../config.default/app.coffee');

// Exercise Game.judge without broadcasting or persisting the result.
const filename = require.resolve('../server/rpc/game/game.coffee');
const harness = new Module(filename, module);
harness.filename = filename;
harness.paths = Module._nodeModulePaths(path.dirname(filename));
harness._compile(coffee.compile(fs.readFileSync(filename, 'utf8') + `
splashlog = (id, game, log)-> game.result = log.comment if log.finished
module.exports = {Game, Player, Chemical, Friend, addPlayerStatus}
`), filename);
const {Game, Player, Chemical, Friend, addPlayerStatus} = harness.exports;
global.M = {users: {updateOne() {}}, rooms: {updateOne() {}, findOne() {}}};

const yandere = 'DoomsdayYandere';
const clown = 'DarkClown';

function setup(...roles) {
  const game = new Game({publish: {channel() {}}});
  game.i18n = {t: (key, params) => key === 'system.judge' ? params.result : key};
  game.rule = {};
  game.day = 3;
  game.phase = 'day';
  game.save = game.saveUserRawLogs = game.prize_check = game.splashjobinfo = () => {};
  for (const role of roles) {
    const id = String(game.players.length + 1);
    const profile = {id, realid: id, name: id};
    function make(type) {
      const player = Player.factory(type, game);
      player.setProfile(profile);
      if (type === yandere) player.setFlag({awakened: true});
      return player;
    }
    let player;
    if (Array.isArray(role)) {
      game.rule.chemical = 'on';
      player = Player.factory(null, game, make(role[0]), make(role[1]), Chemical);
      player.setProfile(profile);
    } else {
      player = make(role);
    }
    game.players.push(player);
    game.participants.push(player);
  }
  return game;
}

function judge(...roles) {
  const game = setup(...roles);
  game.judge();
  return game;
}

const before = setup(yandere, clown);
before.players[0].setFlag({beloved: before.players[1].id, awakened: false});
assert.equal(before.players[0].getTeam(), 'Friend');
before.judge();
assert.equal(before.winner, 'Werewolf');
assert.deepEqual(before.players.map(p => p.winner), [true, true]);

// The death that triggers awakening must not give Cupid a shared win.
const duel = setup(yandere, clown, 'Cupid');
const [awakened, , cupid] = duel.players;
awakened.setFlag({beloved: cupid.id, awakened: false});
cupid.setDead(true, 'punish');
awakened.beforebury(duel);
assert.equal(awakened.getTeam(), yandere);
assert.equal(awakened.getTeamDisp(), yandere);
assert.equal(awakened.isWinner(duel, 'Friend'), false);
duel.judge();
assert.equal(duel.winner, yandere);
assert.equal(duel.result, 'judge.doomsdayYandere');
assert.deepEqual(duel.players.map(p => p.winner), [true, true, false]);
const restored = Game.unserialize(duel.serialize(), duel.ss);
assert.equal(restored.winner, yandere);
assert.equal(restored.players[0].getTeamDisp(), yandere);

// An actual couple still wins as lovers.
const lovers = setup(yandere, 'Human');
const [left, right] = lovers.players;
addPlayerStatus(lovers, left, Friend, right.id);
addPlayerStatus(lovers, right, Friend, left.id);
lovers.judge();
assert.equal(lovers.winner, 'Friend');
assert.equal(lovers.result, 'judge.friendsNormal');
assert.deepEqual(lovers.players.map(p => p.winner), [true, true]);

// A different couple can win without sharing that victory with the yandere.
const otherCouple = setup(yandere, clown, 'TinyGhost');
otherCouple.rule.friendsjudge = 'alive';
const [, first, second] = otherCouple.players;
addPlayerStatus(otherCouple, first, Friend, second.id);
addPlayerStatus(otherCouple, second, Friend, first.id);
otherCouple.judge();
assert.equal(otherCouple.winner, 'Friend');
assert.deepEqual(otherCouple.players.map(p => p.winner), [false, true, true]);

// Chemical team priority is independent of the counts that end the game.
for (const [other, team, winningTeam, won] of [
  ['Lorelei', 'Lorelei', 'Lorelei', true],
  ['Cupid', yandere, yandere, true],
  ['Fox', yandere, 'Fox', false],
  ['Vampire', yandere, 'Vampire', false],
  ['VampirePrincess', yandere, 'Vampire', false],
  ['Dracula', yandere, 'Vampire', false],
  ['Human', yandere, yandere, true],
  ['Werewolf', yandere, yandere, true],
]) {
  for (const pair of [[yandere, other], [other, yandere]]) {
    const game = judge(pair);
    const label = pair.join(' × ');
    assert.equal(game.players[0].getTeam(), team, label);
    assert.equal(game.winner, winningTeam, label);
    assert.equal(game.players[0].winner, won, label);
    if (other === 'Werewolf') assert.equal(game.players[0].werewolfCount(), 2, label);
  }
}

// Neither awakened player can win while the other is alive.
assert.equal(judge(yandere, yandere, clown).finished, false);
assert.equal(judge(yandere, clown, 'Fox').winner, 'Fox');
assert.equal(judge(yandere, clown, 'Werewolf').winner, 'Human');
assert.equal(judge('Werewolf', clown).winner, 'Human');
assert.equal(judge('Human', clown).winner, 'Werewolf');
assert.equal(judge('LoneWolf', 'Human').winner, 'LoneWolf');
assert.equal(judge('LoneWolf', clown).winner, 'Human');

console.log('Doomsday Yandere and Dark Clown OK');
// The game module starts a recurring cleanup job on import.
process.exit(0);
