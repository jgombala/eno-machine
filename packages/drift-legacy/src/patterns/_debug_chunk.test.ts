import { describe,it } from 'vitest';
import { sequence, late } from './primitives';
import { slowcat } from './combinators';
import { MiniNotationParser } from '../parser';
import { segment, ply } from './transformations';
import { rarely } from './probabilistic';
import { chunk } from './chunking';
import { pure, fast } from './primitives';

function iterPattern(n:number, back:boolean){
  const pat = sequence([true, false, false, false]);
  const slices=[] as any[];
  for(let i=0;i<n;i++){const off=i/n; slices.push(back?late(off,pat):late(-off,pat));}
  return slowcat(...slices);
}

function dump(p:any){
  return p({begin:0,end:8})
   .filter((e:any)=>e.value===true)
   .map((e:any)=>[Number(e.whole.begin.toFixed(3)),Number(e.whole.end.toFixed(3))]);
}

describe('dbg',()=>{it('x',()=>{
  console.log('back true', dump(iterPattern(4,true)));
  console.log('back false', dump(iterPattern(4,false)));

  const parser = new MiniNotationParser();
  const base = parser.parse('[0 <4 3 <2 5>>*2](<3 5>,8)');
  const pre = rarely((p)=>ply(2,p), segment(4, base));
  const ch = chunk(pure(4), (p)=>fast(2,p), pre);

  const summarize = (name:string, p:any) => {
    const out = p({begin:3.5,end:5.5})
      .sort((a:any,b:any)=>a.part.begin-b.part.begin)
      .map((e:any)=>({
        c:+e.whole.begin.toFixed(6),
        w:+(e.whole.end-e.whole.begin).toFixed(6),
        p:+(e.part.end-e.part.begin).toFixed(6),
      }));
    console.log(name, out);
  };
  summarize('pre', pre);
  summarize('chunk', ch);
});});
