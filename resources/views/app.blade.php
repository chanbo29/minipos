<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title inertia>{{ config('app.name', 'MiniPOS') }}</title>
        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" type="image/png" href="/favicon-32.png" sizes="32x32">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        <meta name="theme-color" content="#1e3a8a">
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Noto+Sans+Khmer:wght@400;600;700&display=swap" rel="stylesheet">
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.jsx'])
        @inertiaHead
    </head>
    <body>
        {{-- First-load splash: plain HTML + CSS so it shows before the app's JavaScript is ready. --}}
        <div id="boot-splash" aria-hidden="true">
            <style>
                #boot-splash{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:18px;background:radial-gradient(700px 400px at 50% 40%,#eff4ff,#f7f8fa 70%);font-family:Inter,system-ui,sans-serif;transition:opacity .35s ease,visibility .35s}
                #boot-splash.is-done{opacity:0;visibility:hidden}
                #boot-splash .bs-mark{position:relative;width:132px;height:132px;display:flex;align-items:center;justify-content:center}
                #boot-splash .bs-mark::before{content:"";position:absolute;inset:0;border-radius:50%;border:5px solid #e5e7eb;border-top-color:#2563eb;border-right-color:#60a5fa;animation:bs-spin .9s linear infinite}
                #boot-splash .bs-mark::after{content:"";position:absolute;inset:14px;border-radius:50%;background:#fff;box-shadow:0 12px 30px rgba(37,99,235,.18)}
                #boot-splash img{position:relative;z-index:1;width:86px;height:86px;object-fit:contain;animation:bs-breathe 1.6s ease-in-out infinite}
                #boot-splash b{font-size:22px;letter-spacing:-.02em;color:#0f172a}#boot-splash b span{color:#2563eb}
                #boot-splash small{color:#64748b;font-size:13px;letter-spacing:.2em;text-transform:uppercase;margin-top:-10px}
                @keyframes bs-spin{to{transform:rotate(360deg)}}
                @keyframes bs-breathe{0%,100%{transform:scale(1)}50%{transform:scale(.92)}}
                @media (prefers-reduced-motion:reduce){#boot-splash *,#boot-splash *::before{animation:none!important}}
            </style>
            <div class="bs-mark"><img src="/images/minipos-logo-160.png" alt=""></div>
            <b>Mini<span>POS</span></b>
            <small>Simple · Fast · Smart</small>
            <script>document.getElementById('boot-splash').dataset.start = Date.now();</script>
        </div>
        @inertia
    </body>
</html>
