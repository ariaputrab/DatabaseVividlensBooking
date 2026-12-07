/* VividLens - Guard login (Supabase Auth) + auto-logout setelah 10 menit tidak aktif.
   Dipasang di halaman admin (index.html) SETELAH script supabase-js. */
(function () {
    const SUPABASE_URL = "https://aizhweokxpxfrczqsuik.supabase.co";
    const SUPABASE_KEY = "sb_publishable_bEKjQ-KQvs3GZpH0eVaHbw_N0ssNYKp";
    const IDLE_MS = 10 * 60 * 1000;          // 10 menit
    const LAST_KEY = 'vividlens_last_active'; // per tab
    const LOGIN_PAGE = 'login.html';

    // Sembunyikan seluruh halaman sampai sesi terverifikasi
    document.documentElement.classList.add('pin-locked');

    // Sesi disimpan di sessionStorage: tab/browser ditutup = otomatis logout
    const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storage: window.sessionStorage } });
    window.vividSb = sb; // dipakai ulang oleh index.html

    const now = () => Date.now();
    const lastActive = () => { try { return parseInt(sessionStorage.getItem(LAST_KEY) || '0', 10); } catch (e) { return 0; } };
    const touch = () => { try { sessionStorage.setItem(LAST_KEY, String(now())); } catch (e) {} };
    const isIdle = () => now() - lastActive() > IDLE_MS;

    let leaving = false;
    async function logout(reason) {
        if (leaving) return;
        leaving = true;
        try { await sb.auth.signOut(); } catch (e) {}
        try { sessionStorage.removeItem(LAST_KEY); } catch (e) {}
        location.replace(LOGIN_PAGE + (reason ? '?reason=' + reason : ''));
    }

    window.handleLogout = function () {
        if (confirm('Keluar dari dasbor VividLens?')) logout();
    };

    function watchIdle() {
        let lastTick = 0;
        const onActivity = () => {
            const n = now();
            if (n - lastTick < 5000) return;          // throttle 5 detik
            lastTick = n;
            if (isIdle()) return logout('idle');       // sudah lewat 10 menit -> jangan diperpanjang
            touch();
        };
        ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach(ev =>
            window.addEventListener(ev, onActivity, { passive: true, capture: true })
        );
        setInterval(() => { if (isIdle()) logout('idle'); }, 15000);
        // Timer tab background bisa ditunda browser, jadi cek lagi saat tab kembali dilihat
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && isIdle()) logout('idle');
        });
        // Logout di tab lain -> tab ini ikut keluar
        sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') logout(); });
    }

    (async function check() {
        try {
            // getUser() memvalidasi token ke server Supabase, bukan cuma baca sessionStorage
            const { data, error } = await sb.auth.getUser();
            if (error || !data || !data.user) return logout();
            if (isIdle()) return logout('idle');
            touch();
            document.documentElement.classList.remove('pin-locked');
            watchIdle();
        } catch (e) {
            logout();
        }
    })();
})();
