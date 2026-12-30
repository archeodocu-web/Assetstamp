// Vertex coordinates are stored in the scene. The closing target stays usable
// at different zoom levels, without swallowing nearby corners on tiny objects.
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
export function closes(vertices,cursor) {
  if (vertices.length<3 || !cursor) return false;
  const radius=Math.min(8, distance(vertices[0],vertices[1])/3,
    distance(vertices[0],vertices.at(-1))/3);
  return distance(vertices[0],cursor)<=radius;
}

export function paintPolygon(g,vertices,cursor) {
  const first=vertices[0], end=vertices.at(-1);
  const snap=closes(vertices,cursor);
  const next=snap ? first : cursor ?? end;
  g.save();
  g.lineJoin="round";
  g.beginPath();
  g.moveTo(first.x,first.y);
  for (const p of vertices.slice(1)) g.lineTo(p.x,p.y);
  g.lineTo(next.x,next.y);
  g.fillStyle="#ffd98832";
  g.fill("evenodd");
  g.lineWidth=4;g.strokeStyle="#151922";g.stroke();
  g.lineWidth=2;g.strokeStyle="#ffda91";g.stroke();
  if (!snap && vertices.length>=2) {
    g.beginPath();g.moveTo(next.x,next.y);g.lineTo(first.x,first.y);
    g.setLineDash([4,4]);g.strokeStyle="#ffffffcc";g.lineWidth=1.5;g.stroke();
    g.setLineDash([]);
  }
  for (let i=vertices.length-1;i>=0;i--) {
    const p=vertices[i];
    g.beginPath();g.arc(p.x,p.y,i ? 3.5 : snap ? 8 : 5,0,Math.PI*2);
    g.fillStyle=i ? "#ffda91" : "#71f0c2";g.fill();
    g.lineWidth=1.8;g.strokeStyle="#111921";g.stroke();
  }
  g.restore();
}
