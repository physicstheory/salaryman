// Shops: every kind of room is designed apart from the next, stocked, and walkable from the door to every stop; storefronts differ along a street.
//   PLAYWRIGHT=<path> node Game/tools/shops-test.cjs [folder for pictures]
// Runs on a small bench page (shops-test.html) instead of the whole game, so it takes seconds.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict"), { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const web = path.resolve(__dirname, "../../Web"), vendor = path.resolve(__dirname, "../vendor"), shots = process.argv[2], errors = [];
const types = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png" };
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]), f = u === "/" ? path.join(__dirname, "shops-test.html") : u.startsWith("/vendor/") ? path.join(vendor, u.slice(8)) : path.join(web, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); r.end(d); }); });
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const p = await browser.newPage({ viewport: { width: 1120, height: 630 } }); p.on("pageerror", e => errors.push(String(e)));
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const save = (name, url) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, name + ".jpg"), Buffer.from(url.split(",")[1], "base64")); } };
    const looks = new Set(); let rooms = 0;
    for (const brand of ["eleven", "petmart", "pharmacy", "books", "clothes", "arms", "dokoto", "plaza"]) {
      const same = new Set(), of = brand === "plaza" ? 1 : 3;
      for (let n = 0; n < of; n++) {
        const r = await p.evaluate(([brand, n, shot]) => {
          const s = { brand, door: [n * 50, 5], name: SHOP_BRANDS[brand].name }; shops.list.push(s);
          const R = ShopRooms.room(s, brand === "plaza" ? { key: "plaza:0" } : {}), a = ShopRooms.audit(R); Object.values(interior.rooms).forEach(o => { o.group.visible = o === R; });
          camera.position.set(R.ox + R.W * .42, 402.7, R.oz + R.D * .44); camera.lookAt(R.ox - R.W * .25, 401.1, R.oz - R.D * .25); renderer.render(scene, camera);
          return { ok: a.ok, entry: a.entry, bad: a.bad, look: [R.design.ceil, R.design.wall, R.design.floorM, R.design.trim].join("/"), tris: renderer.info.render.triangles, calls: renderer.info.render.calls, shot: shot ? renderer.domElement.toDataURL("image/jpeg", .9) : "" };
        }, [brand, n, shots && !n]);
        assert.ok(r.ok && r.entry, `${brand} ${n}: a stop cannot be reached: ${JSON.stringify(r.bad)}`); assert.ok(r.tris > 8000, `${brand} ${n} is bare (${r.tris} triangles)`); assert.ok(r.tris < 140000 && r.calls < 160, `${brand} ${n} is too heavy (${r.tris} triangles, ${r.calls} draws)`);
        same.add(r.look); looks.add(brand + r.look); rooms++; if (r.shot) save("room-" + brand, r.shot);
      }
      assert.equal(same.size, of, `two ${brand} shops share one design`);
    }
    const f = await p.evaluate(async () => {
      Object.values(interior.rooms).forEach(o => { o.group.visible = false; });
      world.cities = [{ retailWindows: Array.from({ length: 14 }, (_, i) => ({ x: (i - 7) * 15, y: 1.85, z: 0, ry: 0, w: 6.6, fw: 10 + ((i * 7) % 3) * 2.5, h: 2.7, type: 0 })) }]; player.pos.set(0, 0, 6);
      for (let i = 0; i < 40 && ShopLife.update(true); i++); scene.background = new THREE.Color(0xbcd0e0); scene.add(new THREE.HemisphereLight(0xdfeaff, 0x8a8478, 1)); camera.position.set(-12, 1.7, 13); camera.lookAt(4, 2, 0); renderer.render(scene, camera);
      return { rep: ShopLife.report(), rooms: ShopRooms.errors, shot: renderer.domElement.toDataURL("image/jpeg", .9) };
    });
    save("street", f.shot);
    assert.ok(f.rep.total >= 14 && f.rep.live === f.rep.total, `storefronts missing: ${JSON.stringify(f.rep)}`);
    assert.deepEqual(f.rep.errors, []); assert.deepEqual(f.rooms, []); assert.deepEqual(errors, []);
    console.log(`PASS ${rooms} rooms, ${looks.size} designs, every stop reachable; ${f.rep.total} storefronts, ${Math.round(f.rep.tris / f.rep.total)} triangles each`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });
