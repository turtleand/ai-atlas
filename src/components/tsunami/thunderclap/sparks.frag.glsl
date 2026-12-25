varying vec2 point;
varying vec3 shine;
void main(){
  gl_FragColor=vec4(shine,exp(-point.x*point.x*3.11-point.y*point.y*4.25));
}
