export type StudioDragColumn='left'|'center'|'right';
export type StudioDragRow={id:string;top:number;bottom:number};
export type StudioDragBand={id:StudioDragColumn;left:number;right:number;rows:StudioDragRow[]};
export type StudioDragTarget={col:StudioDragColumn;index:number;before:boolean;id:string|null};
/** All coordinates are viewport CSS pixels, already incorporating the current preview zoom. */
export function pickStudioDrop(bands:readonly StudioDragBand[],x:number,y:number,limit:number):StudioDragTarget|null{
 if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(y)>limit)return null;
 const band=bands.find(b=>x>=b.left&&x<=b.right);if(!band)return null;
 const rows=[...band.rows].sort((a,b)=>a.top-b.top);
 for(let i=0;i<rows.length;i++){const r=rows[i];if(y<r.top+(r.bottom-r.top)/2)return {col:band.id,index:i,before:true,id:r.id};if(y<=r.bottom)return {col:band.id,index:i+1,before:false,id:r.id};}
 return {col:band.id,index:rows.length,before:false,id:rows.at(-1)?.id??null};
}
export function studioWheelDelta(deltaX:number,deltaY:number,mode:number,pageHeight:number){
 const unit=mode===1?16:mode===2?Math.max(1,pageHeight):1;
 return {left:deltaX*unit,top:deltaY*unit};
}
