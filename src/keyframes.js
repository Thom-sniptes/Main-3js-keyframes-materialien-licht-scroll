// Section-IDs wie bisher. Kamera allein — keine Eingriffe in die GLB-Tracks.
function frame(position,target=[0,0,0],fov=41) {
  return {easing:'easeInOutSine',camera:{position,target,fov,easing:'inherit'}};
}
function station(x,y,z,fov=41) {
  return {
    desktop:frame([x,y,z],[0,0,0],fov),
    tablet:frame([x,y,z+1.7],[0,0,0],fov),
    mobile:frame([x*0.4,y,z+5.8],[0,0,0],fov)
  };
}
export const KEYFRAMES={
  hero:station(0,0.15,5.4),
  portfolio:station(0.3,0.2,5.0),
  section3:station(0.6,0.55,5.2),
  section4:station(0,0.35,5.5),
  section5:station(-0.4,0.15,5.1),
  section6:station(-0.2,0.5,5.4),
  section7:station(0,0.15,5.4)
};
