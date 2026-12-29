/* Cestalt ECharts bootstrap: resolves Almanac CSS tokens to sRGB, lazy-inits boxes. */
(function () {
  "use strict";

  var TOKEN_VARS = {
    "$accent": "--color-accent",
    "$accent2": "--color-accent-2",
    "$danger": "--color-error",
    "$ink": "--color-ink",
    "$muted": "--color-muted",
    "$rule": "--color-rule",
    "$grid": "--color-grid",
    "$paper": "--color-sheet",
    "$tooltipBg": "--color-sheet",
    "$cold": "--color-band-cold",
    "$neutralBand": "--color-band-neutral",
    "$hot": "--color-band-hot",
    "$okBg": "--gauge-zone-ok",
    "$warnBg": "--gauge-zone-warn",
    "$dangerBg": "--gauge-zone-danger",
    "$sliderBg": "--bg-lamp-neutral",
    "$sliderFill": "--bg-lamp-cold",
    "$dim1": "--chart-dim-1",
    "$dim2": "--chart-dim-2",
    "$dim3": "--chart-dim-3",
    "$dim4": "--chart-dim-4",
    "$dim5": "--chart-dim-5"
  };

  var palette = {};
  var fontFamily = "sans-serif";
  var instances = [];
  var boxObserver = null;
  var booted = false;

  function cssVar(name, fallback) {
    var val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return val || fallback || "";
  }

  function colorToHex(colorStr, fallback) {
    if (!colorStr) {
      return fallback || "#333333";
    }
    try {
      var canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      var ctx = canvas.getContext("2d");
      if (!ctx) {
        return colorStr;
      }
      ctx.fillStyle = "#000000";
      ctx.fillStyle = colorStr;
      ctx.fillRect(0, 0, 1, 1);
      var d = ctx.getImageData(0, 0, 1, 1).data;
      return (
        "#" +
        ((1 << 24) + (d[0] << 16) + (d[1] << 8) + d[2]).toString(16).slice(1)
      );
    } catch (err) {
      return colorStr;
    }
  }

  function buildPalette() {
    Object.keys(TOKEN_VARS).forEach(function (token) {
      var cssName = TOKEN_VARS[token];
      var raw = cssVar(cssName, "");
      palette[token] = raw ? colorToHex(raw) : "#555555";
    });
    fontFamily = cssVar("--font-mono", "") || cssVar("--font-outlier", "") || "monospace";
  }

  function resolveTokens(node) {
    if (typeof node === "string") {
      return Object.prototype.hasOwnProperty.call(palette, node) ? palette[node] : node;
    }
    if (Array.isArray(node)) {
      return node.map(resolveTokens);
    }
    if (node && typeof node === "object") {
      var out = {};
      Object.keys(node).forEach(function (key) {
        out[key] = resolveTokens(node[key]);
      });
      return out;
    }
    return node;
  }

  function initBox(box) {
    if (!box || box.dataset.ecReady === "1") {
      return null;
    }
    if (typeof window.echarts === "undefined") {
      box.dataset.ecReady = "error";
      var p = document.createElement("p");
      p.className = "ec-fallback";
      p.textContent = "交互图表脚本未加载，请查看下方数据表。";
      box.appendChild(p);
      return null;
    }
    var specId = box.getAttribute("data-ec-target");
    var specEl = specId ? document.getElementById(specId) : null;
    if (!specEl) {
      return null;
    }
    var option;
    try {
      option = resolveTokens(JSON.parse(specEl.textContent || "{}"));
    } catch (err) {
      box.dataset.ecReady = "error";
      return null;
    }
    option.textStyle = { fontFamily: fontFamily, color: palette["$ink"] };
    option.backgroundColor = "transparent";
    option.animation = false;

    var renderer = box.getAttribute("data-ec-renderer") === "svg" ? "svg" : "canvas";
    var chart = window.echarts.init(box, null, { renderer: renderer });
    chart.setOption(option, { notMerge: true, lazyUpdate: false });
    box.dataset.ecReady = "1";
    instances.push(chart);
    if (boxObserver) {
      boxObserver.observe(box);
    }
    return chart;
  }

  function initAll(root) {
    var scope = root || document;
    var boxes = scope.querySelectorAll(".ec-box[data-ec-target]");
    Array.prototype.forEach.call(boxes, initBox);
    return boxes.length;
  }

  function boot() {
    if (booted) {
      return;
    }
    booted = true;
    buildPalette();

    var boxes = document.querySelectorAll(".ec-box[data-ec-target]");
    if (!boxes.length) {
      return;
    }

    if ("IntersectionObserver" in window) {
      var seen = new WeakSet();
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && !seen.has(entry.target)) {
              seen.add(entry.target);
              initBox(entry.target);
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "240px 0px 240px 0px", threshold: 0.01 }
      );
      Array.prototype.forEach.call(boxes, function (box) {
        io.observe(box);
      });
    } else {
      initAll(document);
    }

    var raf = 0;
    function scheduleResize() {
      if (raf) {
        window.cancelAnimationFrame(raf);
      }
      raf = window.requestAnimationFrame(function () {
        raf = 0;
        instances.forEach(function (chart) {
          if (chart && !chart.isDisposed()) {
            chart.resize();
          }
        });
      });
    }
    window.addEventListener("resize", scheduleResize, { passive: true });
    if ("ResizeObserver" in window) {
      boxObserver = new ResizeObserver(function () {
        scheduleResize();
      });
      instances.forEach(function (chart) {
        if (chart.getDom) {
          boxObserver.observe(chart.getDom());
        }
      });
    }

    window.CestaltCharts = {
      initAll: function () {
        return initAll(document);
      },
      readyCount: function () {
        return document.querySelectorAll('.ec-box[data-ec-ready="1"]').length;
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
