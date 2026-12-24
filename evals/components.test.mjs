import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const kit = fileURLToPath(new URL("../", import.meta.url));
const source = join(kit, "assets/design-systems/default");
function fixture(t) {
  const app = mkdtempSync(join(tmpdir(),"dk app "));
  t.after(() => rmSync(app,{recursive:true,force:true}));
  return app;
}
function put(app, file, text) {
  mkdirSync(dirname(join(app,file)),{recursive:true});
  writeFileSync(join(app,file),text);
}
function inspect(dir, status = 0) {
  const child = spawnSync(process.execPath,[join(kit,"scripts/inspect-components.mjs"),dir],{encoding:"utf8"});
  assert.equal(child.status,status,child.stdout + child.stderr);
  return JSON.parse(child.stdout);
}

test("maps actual named exports for all default components after transfer", t => {
  const app = fixture(t);
  for (const f of ["src/components","tsconfig.json","components.json"]) {
    cpSync(join(source,"showcase",f),join(app,f),{recursive:true});
  }
  const {components} = inspect(app);
  const registry = JSON.parse(readFileSync(join(source,"components/registry.json")));
  for (const c of registry.components) {
    const found = components.find(item => item.imports.includes(c.import));
    assert.ok(found?.exports.includes(c.name),c.name);
  }
  assert.equal(components.length,registry.components.length);
});

test("recognizes custom paths and value exports without executing code", t => {
  const app = fixture(t);
  put(app,"tsconfig.app.json",`{ // alias
    "compilerOptions":{"baseUrl":"./client","paths":{"~/*":["app/*"],},}
  }`);
  put(app,"components.json",'{"aliases":{"components":"~/widgets"}}');
  put(app,"client/app/widgets/Button.tsx",`
    throw Error("never execute");
    // export function Fake(){}
    const fake = "export default Foo";
    export type Props = {};
    export { Btn as Button, type Hidden };
    export default function Demo() {}
  `);
  const before = readdirSync(app,{recursive:true});
  assert.deepEqual(inspect(app).components,[{path:"client/app/widgets/Button.tsx",
    exports:["Button","default"],imports:["~/widgets/Button"]}]);
  assert.deepEqual(readdirSync(app,{recursive:true}),before);
});

test("skips inherited samples, tests and linked files, reports malformed config",t => {
  const app = fixture(t);
  put(app,"tsconfig.json","{");
  put(app,"design-system/showcase/src/components/head.tsx","export const Fake = 1");
  put(app,"src/components/Button.test.tsx","export function Test() {}");
  symlinkSync(join(app,"design-system/showcase/src/components"),join(app,"src/components/linked"),"dir");
  const data = inspect(app);
  assert.equal(data.components.length,0);
  assert.equal(data.warnings.length,1);
  assert.ok(inspect(join(source,"showcase"),1).error);
});
