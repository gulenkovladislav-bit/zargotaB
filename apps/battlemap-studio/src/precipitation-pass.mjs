// Keep the map and grid at native resolution. On large outputs, render only a
// broad weather layer into a smaller transparent texture, then place that
// layer back into the painter's stack at its original position.
const LONG_EDGE = 1920;

const copyVertex = `#version 300 es
out vec2 texCoord;
void main() {
  texCoord = vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1));
  gl_Position = vec4(texCoord*2.0-1.0,0,1);
}`;
const copyFragment = `#version 300 es
precision highp float;
in vec2 texCoord;
out vec4 pixel;
uniform sampler2D lowWeather;
uniform sampler2D maskImage;
uniform mat3 inverseView;
uniform vec2 viewport;
void main() {
  vec2 screen = vec2(texCoord.x,1.0-texCoord.y) * viewport;
  vec2 uv = (inverseView * vec3(screen,1.0)).xy;
  if (any(lessThan(uv,vec2(0))) || any(greaterThan(uv,vec2(1))) || texture(maskImage,uv).a < .001) {
    pixel = vec4(0);
  } else {
    pixel = texture(lowWeather,texCoord);
  }
}`;

export class PrecipitationPass {
  constructor(gl,compile) {
    this.gl=gl;
    this.compile=compile;
  }

  prepare(width,height) {
    const gl=this.gl;
    if(!this.program) {
      const program=gl.createProgram();
      const vert=this.compile(gl,gl.VERTEX_SHADER,copyVertex),frag=this.compile(gl,gl.FRAGMENT_SHADER,copyFragment);
      gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);
      gl.deleteShader(vert);gl.deleteShader(frag);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        const error=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw Error('Weather composition: '+error);
      }
      this.program=program;
      gl.useProgram(program);
      gl.uniform1i(gl.getUniformLocation(program,'lowWeather'),5);
      gl.uniform1i(gl.getUniformLocation(program,'maskImage'),1);
      this.viewLocation=gl.getUniformLocation(program,'inverseView');
      this.viewportLocation=gl.getUniformLocation(program,'viewport');
      this.framebuffer=gl.createFramebuffer();
      this.texture=gl.createTexture();
    }
    if(this.width===width && this.height===height) return this.complete;
    this.width=width;this.height=height;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,this.texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.texture,0);
    this.complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return this.complete;
  }

  draw(renderer,view,rect) {
    const gl=this.gl,{width,height}=renderer.canvas;
    const scale=LONG_EDGE/Math.max(width,height);
    // Small masks and nearly-native outputs are cheaper to draw directly.
    if(scale>=.85 || rect[2]*rect[3]<900000) return false;
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    const complete=this.prepare(w,h);
    gl.useProgram(renderer.program);
    if(!complete) return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
    gl.viewport(0,0,w,h);
    gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const x=Math.floor(rect[0]*w/width)-1,y=Math.floor(rect[1]*h/height)-1;
    gl.scissor(x,y,Math.ceil((rect[0]+rect[2])*w/width)-x+1,Math.ceil((rect[1]+rect[3])*h/height)-y+1);
    // Store straight shader output as premultiplied RGBA for linear filtering.
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ZERO,gl.ONE,gl.ZERO);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,width,height);gl.scissor(...rect);
    gl.useProgram(this.program);
    gl.uniformMatrix3fv(this.viewLocation,false,view.inverse);
    gl.uniform2f(this.viewportLocation,renderer.width,renderer.height);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.texture);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(renderer.program);
    return true;
  }

  destroy() {
    const gl=this.gl;
    if(this.framebuffer) gl.deleteFramebuffer(this.framebuffer);
    if(this.texture) gl.deleteTexture(this.texture);
    if(this.program) gl.deleteProgram(this.program);
  }
}
