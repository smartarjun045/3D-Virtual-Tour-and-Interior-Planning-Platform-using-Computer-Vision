import assert from 'node:assert/strict'
import {sequence, playback, turn} from '../src/cinematic.ts'

const rooms=[{x:1,z:1},{x:5,z:1},{x:5,z:5},{x:1,z:5},{x:9,z:5}].map((p,index)=>({...p,index,yaw:index*1.7}))
const free=(x,z)=>x>0&&x<10&&z>0&&z<6&&!(Math.abs(x-3)<.22&&Math.abs(z-3)>.4)&&!(x>6&&x<8)
const cues=sequence(rooms,free,10)
assert.equal(cues.filter(c=>c.fade===1&&c.duration===0).length,1)
const next=playback(cues)
const seen=new Set()
let prev=next(0)
for(let i=0;i<12000;i++){
 const p=next(1/60)
 assert(free(p.x,p.z))
 seen.add(p.index)
 if(p.fade<.99 && prev.fade<.99){
   assert(Math.hypot(p.x-prev.x,p.z-prev.z)<.03)
   assert(Math.abs(turn(p.yaw-prev.yaw))<.025)
 }
 if(p.done)break
 prev=p
}
assert(next(0).done)
assert.equal(seen.size,5)
assert(Math.abs(turn(2*Math.PI-.01)+.01)<1e-6)
console.log('5 rooms, detours, blocked passage, heading and completion passed')
