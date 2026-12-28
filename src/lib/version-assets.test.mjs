import test from 'node:test';import assert from 'node:assert/strict';import {versionAssets} from './version-assets.mjs';
test('prepare published module and styling, skip third-party and duplicate assets',()=>{
 const html='<script type="module" crossorigin src="/Playboard/assets/app-x.js"></script><link rel="stylesheet" href="/Playboard/assets/app-x.css"><link rel="modulepreload" href="/Playboard/assets/lib.js"><script type="module" src="https://example.com/x.js"></script><link rel="modulepreload" href="/Playboard/assets/lib.js"><link rel="icon" href="/favicon.ico">';
 assert.deepEqual(versionAssets(html,'https://evepoi.github.io/Playboard/?pb-update=x'),['https://evepoi.github.io/Playboard/assets/app-x.js','https://evepoi.github.io/Playboard/assets/app-x.css','https://evepoi.github.io/Playboard/assets/lib.js'])
});
