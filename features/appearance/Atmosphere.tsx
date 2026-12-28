"use client";

import { useEffect, useRef } from "react";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import { Landscape } from "./Landscape";
import {
  createMaterialMaps,
  MATERIAL_SIZE,
  fragmentSource,
  vertexSource,
} from "./material";

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

// This canvas never handles input, layout, data, or navigation. CSS supplies
// the matching still material before hydration and when the GPU is unavailable.
export function Atmosphere({ minimal = false }: { minimal?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { preferences } = usePreferences();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || preferences.atmosphere !== "live") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const transparency = window.matchMedia(
      "(prefers-reduced-transparency: reduce)",
    );
    const narrow = window.matchMedia("(max-width: 600px)");
    const contrast = window.matchMedia("(prefers-contrast: more)");
    const root = document.documentElement;
    let cleanup = () => {};
    let cancelLaunch = () => {};
    const eligible = () =>
      !reduced.matches &&
      !transparency.matches &&
      !contrast.matches &&
      document.visibilityState !== "hidden";
    const launch = () => {
      cleanup();
      cleanup = () => {};
      if (!eligible()) return;
      const gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: true,
      });
      if (!gl || gl.isContextLost()) return;
      const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
      const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
      const program = gl.createProgram();
      const buffer = gl.createBuffer();
      const texture = gl.createTexture();
      let frame = 0,
        visible = false,
        stopped = false,
        timer = 0;
      let disconnectResize = () => {};
      let pauseUntil = 0;
      const onInteraction = () => {
        pauseUntil = performance.now() + 240;
      };
      let quality = narrow.matches ? 0.65 : 0.55;
      let slowFrames = 0;
      const destroy = () => {
        stopped = true;
        cancelAnimationFrame(frame);
        window.clearTimeout(timer);
        disconnectResize();
        document.removeEventListener("pointerdown", onInteraction);
        document.removeEventListener("keydown", onInteraction);
        canvas.removeAttribute("data-rendering");
        if (vertex) gl.deleteShader(vertex);
        if (fragment) gl.deleteShader(fragment);
        if (program) gl.deleteProgram(program);
        if (buffer) gl.deleteBuffer(buffer);
        if (texture) gl.deleteTexture(texture);
      };
      if (!vertex || !fragment || !program || !buffer || !texture) {
        destroy();
        return;
      }
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        destroy();
        return;
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      const location = gl.getAttribLocation(program, "aPosition");
      if (location < 0) {
        destroy();
        return;
      }
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        MATERIAL_SIZE,
        MATERIAL_SIZE,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        createMaterialMaps(),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(program, "uMaterial"), 0);
      const resolution = gl.getUniformLocation(program, "uResolution");
      const time = gl.getUniformLocation(program, "uTime");
      const dark = gl.getUniformLocation(program, "uDark");
      const particles = gl.getUniformLocation(program, "uParticles");
      gl.uniform1f(gl.getUniformLocation(program, "uMinimal"), minimal ? 1 : 0);
      let w = canvas.clientWidth,
        h = canvas.clientHeight;
      let lastWidth = 0,
        lastHeight = 0;
      const resizeObserver = new ResizeObserver(([entry]) => {
        w = entry.contentRect.width;
        h = entry.contentRect.height;
      });
      resizeObserver.observe(canvas);
      disconnectResize = () => resizeObserver.disconnect();
      document.addEventListener("pointerdown", onInteraction, {
        passive: true,
      });
      document.addEventListener("keydown", onInteraction);
      const resize = () => {
        if (!w || !h) return false;
        const scale = Math.min(quality, Math.sqrt(260000 / (w * h)));
        const width = Math.max(1, Math.round(w * scale)),
          height = Math.max(1, Math.round(h * scale));
        if (lastWidth !== width || lastHeight !== height) {
          canvas.width = width;
          canvas.height = height;
          gl.viewport(0, 0, width, height);
          gl.uniform2f(resolution, width, height);
          lastWidth = width;
          lastHeight = height;
        }
        return true;
      };
      const scheduleFrame = (delay: number) => {
        timer = window.setTimeout(() => {
          if (!stopped && visible) frame = requestAnimationFrame(draw);
        }, delay);
      };
      const draw = (now: number) => {
        if (stopped || !visible || gl.isContextLost()) return;
        // Keep pointer/keyboard input and route rendering ahead of decoration.
        if (now < pauseUntil) {
          scheduleFrame(Math.max(30, pauseUntil - now));
          return;
        }
        const before = performance.now();
        if (resize()) {
          gl.uniform1f(time, (now / 1000) % 600);
          gl.uniform1f(dark, root.dataset.theme === "dark" ? 1 : 0);
          gl.uniform1f(particles, 1);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          if (canvas.dataset.rendering !== "true")
            canvas.dataset.rendering = "true";
        }
        const cost = performance.now() - before;
        if (cost > 20) slowFrames++;
        else slowFrames = Math.max(0, slowFrames - 1);
        if (slowFrames > 6) {
          quality = Math.max(0.35, quality * 0.8);
          slowFrames = 0;
        }
        // Timer + RAF avoids waking JS on every display refresh.
        scheduleFrame(
          Math.max(0, 1000 / (narrow.matches ? 14 : 20) - cost - 8),
        );
      };
      const observer = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
          window.clearTimeout(timer);
          cancelAnimationFrame(frame);
          if (visible && !stopped) frame = requestAnimationFrame(draw);
        },
        { threshold: 0 },
      );
      observer.observe(canvas);
      cleanup = () => {
        observer.disconnect();
        destroy();
      };
    };
    const scheduleLaunch = () => {
      cancelLaunch();
      cleanup();
      cleanup = () => {};
      if (!eligible()) return;
      if (typeof window.requestIdleCallback === "function") {
        const idle = window.requestIdleCallback(launch, { timeout: 1500 });
        cancelLaunch = () => window.cancelIdleCallback(idle);
      } else {
        const timer = window.setTimeout(launch, 400);
        cancelLaunch = () => window.clearTimeout(timer);
      }
    };
    const onLoss = (event: Event) => {
      event.preventDefault();
      cancelLaunch();
      cleanup();
      cleanup = () => {};
    };
    canvas.addEventListener("webglcontextlost", onLoss);
    canvas.addEventListener("webglcontextrestored", scheduleLaunch);
    reduced.addEventListener("change", scheduleLaunch);
    transparency.addEventListener("change", scheduleLaunch);
    contrast.addEventListener("change", scheduleLaunch);
    document.addEventListener("visibilitychange", scheduleLaunch);
    scheduleLaunch();
    return () => {
      cancelLaunch();
      cleanup();
      canvas.removeEventListener("webglcontextlost", onLoss);
      canvas.removeEventListener("webglcontextrestored", scheduleLaunch);
      reduced.removeEventListener("change", scheduleLaunch);
      transparency.removeEventListener("change", scheduleLaunch);
      contrast.removeEventListener("change", scheduleLaunch);
      document.removeEventListener("visibilitychange", scheduleLaunch);
    };
  }, [preferences.atmosphere, minimal]);

  return (
    <div className="bv-atmosphere" aria-hidden="true">
      <Landscape />
      <canvas className="bv-atmosphere-canvas" ref={canvasRef} />
    </div>
  );
}
