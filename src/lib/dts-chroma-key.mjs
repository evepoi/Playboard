// OpenTTD palette index zero is exact RGB 0,0,255. Only connected
// background pixels are made transparent; other blue livery stays intact.
export function removeBlueBackground(pixels,width,height){
 if(!pixels||!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||pixels.length!==width*height*4)return 0
 const seen=new Uint8Array(width*height),queue=new Int32Array(width*height)
 let head=0,tail=0,removed=0
 function visit(x,y){
  if(x<0||y<0||x>=width||y>=height)return
  const p=y*width+x;if(seen[p])return;seen[p]=1
  const i=p*4,blue=pixels[i]===0&&pixels[i+1]===0&&pixels[i+2]===255
  if(!blue&&pixels[i+3]!==0)return
  if(blue&&pixels[i+3]!==0){pixels[i+3]=0;removed++}
  queue[tail++]=p
 }
 for(let x=0;x<width;x++){visit(x,0);visit(x,height-1)}
 for(let y=0;y<height;y++){visit(0,y);visit(width-1,y)}
 while(head<tail){const p=queue[head++],x=p%width,y=Math.floor(p/width);visit(x-1,y);visit(x+1,y);visit(x,y-1);visit(x,y+1)}
 return removed
}

// Trim only fully transparent side columns in a formation preview.
export function opaqueHorizontalBounds(pixels,width,height){
 let left=width,right=-1
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]!==0){left=Math.min(left,x);right=Math.max(right,x)}
 return right<left?{left:0,width}:{left,width:right-left+1}
}
