import {readFileSync,writeFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
const join=parts=>Buffer.concat(parts);
const be=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
function chunk(name,body){
  const data=join([Buffer.from(name),body]);
  return join([be(body.length),data,be(crc32(data))]);
}
const pixels=Buffer.alloc(64*193);
for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const v=x+y/2;
  const green=y>=12&&y<52&&v>29&&v<66&&(v-29)%14<9;
  pixels.set(green?[182,238,153]:[16,18,19],y*193+1+x*3);
}
const icon=join([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',join([be(64),be(64),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
const local=[],central=[];
let offset=0;
for(const file of ['manifest.json','background.js','bridge.js','icon.png']){
  const name=Buffer.from(file),data=file==='icon.png'?icon:readFileSync('extension/'+file);
  const h=Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(33,12);
  h.writeUInt32LE(crc32(data),14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(name.length,26);
  const c=Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);h.copy(c,6,4);c.writeUInt32LE(offset,42);
  local.push(h,name,data);central.push(c,name);offset+=30+name.length+data.length;
}
const end=Buffer.alloc(22);
end.writeUInt32LE(0x06054b50);end.writeUInt16LE(4,8);end.writeUInt16LE(4,10);
end.writeUInt32LE(join(central).length,12);end.writeUInt32LE(offset,16);
writeFileSync('public/fc-alertas-v03.zip',join([...local,...central,end]));
