// The player cards: every kind of memory gets its own design, and an old card keeps the look, the club and the number of its day.
const assert = require("assert"), J = "../wip/dingers/js/"; globalThis.self = globalThis; require(J + "teams.js");
const CD = require(J + "career-cards.js"), C = require(J + "career.js"), L = require(J + "career-life.js");
const want = { commit: "prospect", draft: "prospect", lvAA: "prospect", proHR: "power", mlbHR: "power", debut: "debut", callup: "debut", mvp2031: "honor", champ2032: "honor", allstarMLB: "honor", retire: "legend", hof: "legend", "year-2030-MLB": "base" };
for (const [id, d] of Object.entries(want)) assert.equal(CD.designOf("stage", { id }), d, id);
assert.equal(CD.designOf("card"), "base"); assert.equal(CD.designOf("retire"), "legend");
assert.notEqual(CD.poseOf("stage", { id: "draft" }), CD.poseOf("stage", { id: "commit" }));
const car = C.newCareer({ seed: "cards", name: "River Vale", pos: "CF", style: "power", look: { skin: 3, hair: 2, whiskers: "beard", eyeBlack: false } }, Date.UTC(2026, 11, 17));
C.autopilot(car, () => false, { retireAt: 34, max: 14000 });
const cards = car.book.filter((m) => m.card); assert(cards.length >= 5);
const then = JSON.stringify(cards), serials = cards.map((m) => CD.serial(m, car)), key = cards[0].card.lk;
assert.notEqual(CD.serial({y:2028,n:6,id:"callup"},car),CD.serial({y:2028,n:6,id:"debut"},car));
Object.assign(car.p.look, { skin: 0, hair: 0, whiskers: null, eyeBlack: true }); // a new haircut years later
assert.equal(JSON.stringify(car.book.filter((m) => m.card)), then); assert.deepEqual(car.book.filter((m) => m.card).map((m) => CD.serial(m, car)), serials);
const old = L.lookFrom(key, car.p.look); assert.deepEqual([old.skin, old.hair, old.whiskers, old.eyeBlack], [3, 2, "beard", false]);
assert.equal(L.lookFrom(undefined, car.p.look), car.p.look); assert.equal(L.lookFrom("1|2", car.p.look), car.p.look); // cards from before this, and damaged ones, use today's look
assert(!/River|Vale|Birch/.test(serials.join())); // nothing private in the number
console.log(`dingers cards: ${cards.length} cards, ${Object.keys(want).length} kinds, ok`);
