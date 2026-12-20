import assets from '../scripts/assets.cjs';
import z from 'node:zlib';
import walk from '../data/walk.json' with {type:'json'};
import {terrain,Body} from '../src/body.mjs';
import {navigatorFor} from '../src/routes.mjs';
export const spec=walk;
export const unpack=key=>z.gunzipSync(assets.readGroup(key));
const h=unpack('walking-height');
export const land=terrain(spec,new Uint16Array(h.buffer,h.byteOffset,h.length/2),unpack('floorTypes'));
export const nav=navigatorFor(spec,land,unpack('pathData'));
export function spawn(code='01'){const p=new Body(land,()=>{});p.place(spec.landmarks[code]);return p}
