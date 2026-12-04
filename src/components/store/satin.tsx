"use client";

import { useEffect, useRef } from "react";

// A slow sheet of aubergine satin drawn with three.js behind the size run.
// Purely decorative: it loads only when scrolled near, pauses off screen,
// and is skipped for "reduce motion", data saver and devices without WebGL.

const vertex = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec2 vUv;

  // Long diagonal folds, like fabric laid loosely on a table
  float fold(vec2 p, vec2 dir, float freq, float speed, float amp) {
    return sin(dot(p, dir) * freq + uTime * speed) * amp;
  }
  vec2 foldGrad(vec2 p, vec2 dir, float freq, float speed, float amp) {
    return dir * freq * amp * cos(dot(p, dir) * freq + uTime * speed);
  }

  void main() {
    vUv = uv;
    vec2 p = position.xy;
    vec2 d1 = normalize(vec2(1.0, 0.35));
    vec2 d2 = normalize(vec2(0.6, -1.0));
    vec2 d3 = normalize(vec2(-0.9, 0.5));
    float h = fold(p, d1, 1.6, 0.22, 0.22) + fold(p, d2, 2.7, -0.17, 0.09) + fold(p, d3, 4.1, 0.13, 0.035);
    vec2 g = foldGrad(p, d1, 1.6, 0.22, 0.22) + foldGrad(p, d2, 2.7, -0.17, 0.09) + foldGrad(p, d3, 4.1, 0.13, 0.035);
    vNormal = normalize(vec3(-g.x, -g.y, 1.0));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, h, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uLight;
  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vec3 n = normalize(vNormal);
    // Satin catches light in narrow bands along the folds
    float sheen = pow(max(dot(n, normalize(vec3(-0.35, 0.55, 0.76))), 0.0), 14.0);
    float shade = 0.5 + 0.5 * n.y;
    vec3 col = mix(uBase, uLight, sheen * 0.85 + shade * 0.12);
    // Keep the left side, where the text sits, a touch darker
    col = mix(col, uBase, smoothstep(0.55, 0.0, vUv.x) * 0.45);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function Satin() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || conn?.saveData) return;

    let stop = () => {};
    let cancelled = false;

    const start = async () => {
      const THREE = await import("three");
      if (cancelled) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
      } catch {
        return; // no WebGL: the plain dark band stays
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setClearColor(0x2b1a25, 1);
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      canvas.className = "absolute inset-0 h-full w-full opacity-0 transition-opacity duration-1000";
      el.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
      camera.position.set(0, -0.6, 4.2);
      camera.lookAt(0, 0, 0);

      const material = new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uTime: { value: 0 },
          uBase: { value: new THREE.Color(0x2b1a25) },
          uLight: { value: new THREE.Color(0x4a3040) },
        },
      });
      const geometry = new THREE.PlaneGeometry(8, 5, 160, 100);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.z = -0.08;
      scene.add(mesh);

      const resize = () => {
        const w = el.clientWidth || 1;
        const h = el.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Wide screens see a bit more cloth instead of a stretched one
        camera.position.z = w / h > 1.6 ? 3.4 : 4.2;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(el);

      let visible = true;
      let raf = 0;
      const clock = new THREE.Clock();
      let elapsed = 0;
      const frame = () => {
        raf = 0;
        if (!visible || document.hidden) return;
        elapsed += Math.min(clock.getDelta(), 0.1);
        material.uniforms.uTime.value = elapsed;
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      };
      const play = () => {
        if (!raf && visible && !document.hidden) {
          clock.getDelta();
          raf = requestAnimationFrame(frame);
        }
      };

      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        play();
      });
      io.observe(el);
      document.addEventListener("visibilitychange", play);

      renderer.render(scene, camera);
      requestAnimationFrame(() => canvas.classList.replace("opacity-0", "opacity-100"));
      play();

      stop = () => {
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        document.removeEventListener("visibilitychange", play);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        canvas.remove();
      };
    };

    // Wait until the band is nearly on screen before downloading three.js
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        start().catch(() => {});
      },
      { rootMargin: "300px 0px" },
    );
    near.observe(el);

    return () => {
      cancelled = true;
      near.disconnect();
      stop();
    };
  }, []);

  return <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />;
}
