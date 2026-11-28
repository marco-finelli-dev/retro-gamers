# AUTH-ANTI-BOT-01 — audit, preparazione e attivazione

Data: 28 novembre 2026. Baseline locale: `main`, `cbb53e1`; working tree iniziale pulito.
Stato: **implementazione locale; rollout sospeso per prerequisiti esterni**. Nessun commit, push, deploy, modifica hosted, email inviata o account creato durante questo intervento.

## Riscontri e limiti dell'audit

- Registrazione: `src/components/account/RegisterPage.astro` (IT/EN) → `/api/auth/register` → `supabasePublic.auth.signUp` con anon key → inserimento profilo tramite service role. Ruolo fissato a `user`, stato `active`; il client non può scegliere privilegi. Badge e welcome message seguono la creazione.
- La notifica amministrativa partiva **prima della conferma**, nel medesimo handler. Secondo chiamante: creazione del primo profilo OAuth in `src/lib/supabase/oauth.ts`. Non c'era deduplicazione persistente; `userId` non veniva utilizzato dal sender. Nessun endpoint pubblico dedicato all'invio di questa email trovato.
- Nessun CAPTCHA nei sorgenti. Nessun rate limiter applicativo nel signup. L'esistenza di registrazioni automatiche non è dimostrabile dai nomi: non sono stati letti/eliminati utenti né analizzati log privati. È accertabile la superficie non protetta nei sorgenti e il momento troppo precoce delle notifiche.
- `GET /auth/v1/settings` del progetto configurato, sola lettura: HTTP 200, `disable_signup=false`, `mailer_autoconfirm=false`, email e Google abilitati. Questo conferma la verifica email hosted, ma **non espone** stato CAPTCHA, rate limit, trigger o policy RLS hosted.
- `supabase/config.toml` contiene CAPTCHA commentato, `enable_confirmations=false`, limiti locali predefiniti. **Non rappresenta la configurazione hosted verificata**: non applicarlo al progetto remoto.
- Login: `LoginPage.astro` → `/api/auth/login` → `signInWithPassword`; reinvio: stesso form o registrazione → `/api/auth/resend-confirmation` → `resend`.
- Cambio password: `AccountPage.astro` → `/api/account/change-password`; usa `signInWithPassword` prima di `updateUser`: anch'esso necessita di CAPTCHA. Il controllo provider/password attuale resta presente.
- Recupero password: nessuna route/form né chiamata `resetPasswordForEmail` nel repository. Nessun nuovo flusso inventato. L'endpoint nativo `/recover` esiste in Supabase e va incluso nelle verifiche hosted dopo attivazione.
- Google: `/api/auth/oauth/start` → Supabase authorize → callback PKCE `/api/auth/oauth/callback`. Provider, verifier, redirect e cookie invariati. Nessun nuovo CAPTCHA password imposto al redirect Google.
- Nessun `admin.createUser`/`inviteUserByEmail` né endpoint alternativo di creazione Auth trovato nel frontend. Resta ovviamente raggiungibile l'API nativa Supabase con anon key: è lì che serve l'attivazione CAPTCHA, non basta il widget.
- Hardening finale: eliminato `listUsers` (fino a 10 pagine × 1000 utenti). Restano due lookup puntuali su badge e username prima del signup, per evitare invii email per input non validi: indici univoci hosted verificati il 28 novembre. Un token arbitrario può ancora attivare queste due letture indicizzate, non scansioni utenti. Unicità email delegata ad Auth, username/user_id ai vincoli DB. Un nonce casuale generato sul server e restituito da Auth distingue il nuovo account da un retry di account non confermato senza profilo: nessuna scrittura/rollback su account preesistenti. Nessun Siteverify anticipato o rate limit in memoria. La risposta duplicato può ora seguire i limiti/invii di conferma nativi di Supabase; il reinvio esplicito resta disponibile.

## Modifiche locali

- `AuthCaptcha.astro` + `auth-captcha-client.ts`: widget condiviso senza dipendenze aggiuntive, IT/EN, tema del sito, larghezza flessibile, caricamento alla visibilità (anche tab sicurezza nascosto), errore/timeout/scadenza, riprova e reset dopo ciascuna richiesta. Google resta accessibile se il widget non carica. Nessun invio automatico dopo il challenge.
- `supabase/captcha.ts`: controllo di presenza/formato quando la Site Key è configurata, passaggio `options.captchaToken` a **Supabase Auth** e gestione localizzata di `captcha_failed`/429. Non chiama Siteverify: il token monouso viene riscattato solo da Supabase.
- Quattro handler predisposti: register, login, resend-confirmation, change-password. Cache privata/no-store. Nessun token/password aggiunto ai log.
- `supabase/auth.ts`: dopo `getUser(token)` autorevole, richiede `email_confirmed_at` prima di risolvere il profilo. Non usa user_metadata come prova. Callback OAuth richiede la stessa conferma. Nessuna modifica a ruoli, sessioni persistite o dati utenti.
- Notifiche: rimosso l'invio immediato. Solo le nuove registrazioni del sito e i nuovi profili OAuth vengono accodati, quando la funzione è abilitata. Al **primo login riuscito con email confermata** (o primo callback Google verificato) il server rilegge Auth/profilo, acquisisce atomicamente la riga e invia. Nessun backfill degli utenti storici.
- La conferma hosted termina attualmente su una pagina informativa, non su un callback server affidabile: l'invio non è istantaneo al click email. Chi conferma senza accedere rimane pending. Per un evento esattamente al momento della conferma servirebbe un webhook/worker hosted autenticato: non aggiunto arbitrariamente.
- `auth-registration-notifications.sql`: proposta additiva di un registro separato, senza modificare i profili. PK `user_id`, RLS, revoca totale per public/anon/authenticated, accesso solo service_role. **Non applicata a production.**
- Claim `pending → sending` condizionale e atomico. Dopo l'invio: `sent` o `failed`. Nessun reset automatico di `sending`/`failed`: un timeout potrebbe nascondere un invio riuscito. Idempotency key Resend per utente come seconda difesa. Garanzia **at-most-once dispatch**, non consegna garantita: crash/errore possono perdere la notifica e richiedono riconciliazione manuale. Tracciabilità utenti resta nel normale pannello Admin; quella degli invii nel registro server-only.

## Verifica email, community e RLS

Commenti autenticati, reazioni e voto recensione usano `getUserSessionFromCookies`; il controllo autorevole aggiunto rifiuta un account non confermato. La route commenti distingue un'identità rifiutata da un vero guest: nessuna promozione automatica a lettore verificato. Restano invariati i commenti guest moderati (honeypot/rate limit già esistenti) e i sondaggi che consentono partecipazione anonima per design.

Gli SQL versionati di review_ratings/comment_reactions usano `auth.uid()` e vincoli sul destinatario/commento; non controllano direttamente `auth.users.email_confirmed_at`. Quiz e survey usano percorsi server/service role. Con conferma email hosted obbligatoria, un signup non confermato non ottiene una sessione. **Le policy/GRANT effettivamente installate, eventuali hook esterni e i limiti hosted non sono stati verificati via accesso SQL amministrativo**: non si certifica RLS hosted da soli file locali. Non modificati permessi preesistenti.

Build finale `npm run build`: **PASS** (solo warning Vite chunk >500 kB noto). `git diff --check`: **PASS**. Scansione dei file modificati/nuovi e del bundle client (510 file): nessuna occorrenza dei valori dei segreti configurati nel progetto. Nessuna nuova dipendenza. Log locali: `/tmp/rg-auth-antibot-suite.log`, `/tmp/rg-auth-antibot-build.log`.

## Configurazione manuale e ordine sicuro

1. Cloudflare Dashboard → **Turnstile → Add widget**, tipo **Managed**. Consentire `www.retro-gamers.it` e gli altri hostname realmente usati (apex se usato). Per staging usare un widget/hostname separato. Non autorizzare hostname arbitrari; niente test key in produzione.
2. Conservare la **Secret Key solo in Supabase**. In Vercel → progetto frontend → Settings → Environment Variables, predisporre `PUBLIC_TURNSTILE_SITE_KEY` con la **Site Key pubblica reale** nell'ambiente corretto. Nessuna Secret Key in Vercel/browser/repository è richiesta per l'integrazione nativa.
3. Revisionare e applicare manualmente `docs/supabase/auth-registration-notifications.sql` al progetto Supabase corretto. Non eseguire un push globale delle migrazioni/config. Poi predisporre `AUTH_REGISTRATION_NOTIFICATIONS_ENABLED=true` in Vercel. Finché manca questa configurazione, le nuove email amministrative sono intenzionalmente sospese; la registrazione non dipende dalla tabella.
4. Verificare in Supabase → Authentication → Providers / Email che **Confirm email** resti attivo. Controllare **Authentication → Rate Limits** e limiti SMTP effettivi. Non copiare i limiti locali e non restringere indiscriminatamente IP condivisi/VPN. Le richieste passano da Vercel: verificare la corretta attribuzione degli IP nei limiti hosted prima di cambiarli.
5. Preparare una Preview/staging con tutti i form compatibili, poi pubblicare il frontend compatibile con Site Key reale e verificare il widget su login, registrazione, reinvio e cambio password. **CAPTCHA hosted ancora spento durante questo passaggio**. Una Site Key da sola non protegge l'API nativa.
6. Solo dopo: Supabase → **Authentication → Bot and Abuse Protection → Enable CAPTCHA protection**, provider **Cloudflare Turnstile**, incollare la Secret Key del medesimo widget. Non cambiare Site URL, provider Google, redirect allowlist o template email.
7. Eseguire la checklist sotto. Se fallisce, non distribuire ulteriori fix alla cieca: conservare i dati e diagnosticare. Un eventuale rollback del frontend a una versione senza widget richiede prima la disattivazione coordinata del CAPTCHA hosted, altrimenti impedirebbe login/reinvio/cambio password.

Prerequisiti mancanti in questa sessione: Site Key reale, configurazione/Secret Key hosted verificabile, installazione del registro notifiche, verifica policy e limiti hosted. Non eseguire commit/push/deploy finché questi gate non sono risolti e il rollout approvato non è sicuro.

## Test e prove disponibili

- Suite finale `node --test tests/*.test.mjs`: **274 PASS, 0 FAIL, 0 SKIP**; include handler reali con trasporto simulato, metadata IT/EN, nessun profilo/sessione/modifica password dopo rifiuto provider, account non verificato, token assente/malformato, rifiuto token scaduto/non valido/riusato **simulato**, una notifica con login concorrenti, nessun backfill, errore consegna senza reinvio automatico.
- Test client: scadenza/errore/reset; comunicazione col precedente script inline Account; stato fail-closed prima del caricamento. Non si confonde questo con una verifica del provider reale.
- PostgreSQL 16 isolato, socket privato, nessun TCP/credenziale progetto: SQL applicato, RLS e GRANT verificati; 8 claim concorrenti → 1 vincitore; reinserimento idempotente non riapre un invio. Cluster chiuso e rimosso al termine.
- HTTP locale reale, chiave pubblica di test: register/login/resend senza token → **400 captcha_failed**, `private, no-store`, nessuna chiamata Auth dal ramo rifiutato.
- Browser locale reale: login IT light/dark 390; registrazione IT mobile; registrazione EN dark 1280 e light 430; login EN mobile. Widget ufficiale con chiave Cloudflare di test, nessun overflow osservato, nessun errore console osservato; nessun submit. Non è un test anti-bot hosted né un test su telefono fisico.
- Nessun recupero password end-to-end (flusso frontend assente), login reale, nuovo account, conferma reale, invio admin, voto o commento production. OAuth runtime e tab sicurezza autenticato restano da verificare con account controllato. Nessuna modifica Sanity/Supabase.

## Checklist dopo l'attivazione (account controllato, non utenti terzi)

1. Registrazione legittima: CAPTCHA reale → conferma inviata; **zero email admin prima della conferma**; profilo visibile in Admin.
2. Senza token, con token invalido/scaduto e replay: rifiuto sia dal frontend sia da `/auth/v1/signup` diretto con anon key. Verificare nessun account/profilo creato. Non riutilizzare token reali nei log.
3. Email confermata → primo login riuscito → una sola email admin; login ripetuti/concorrenti → nessuna duplicazione. Chi non conferma → nessuna email admin. Controllare stato sent/pending del registro.
4. Login utente esistente, reinvio conferma, cambio password (utente controllato), Google OAuth e refresh della sessione. Account/commenti/reazioni/voti autorizzati restano accessibili; account non confermato/non autorizzato rifiutato. Non usare voti/statistiche reali per il test.
5. Verificare `/recover` nativo in ambiente isolato con e senza captchaToken; non dichiarare disponibile un form recovery del sito che non esiste.
6. IT/EN desktop/mobile, tastiera, scadenza durante la compilazione, script Cloudflare bloccato e riprova. Il form conserva i campi e richiede un nuovo token, senza ripetere richieste automaticamente.
7. Controllare log server senza segreti, metriche signup/provider, errori CAPTCHA e rate limit. Nessun ban basato sui nomi; nessuna cancellazione di utenti sospetti senza verifica separata.

## Fonti primarie

- [Supabase CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha)
- [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase Auth v2.193.0 routing](https://github.com/supabase/auth/blob/v2.193.0/internal/api/api.go) (versione annotata nel collegamento CLI locale; non prova della versione hosted corrente).
- [Turnstile rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/)
- [Turnstile token validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

## Hardening e prerequisiti hosted — 28 novembre 2026

- Baseline ancora `main cbb53e16ed7fef80761353cb9432b1499603aef7`, remoto allineato prima del rilascio. Nessun altro cantiere nel diff.
- Cloudflare: widget Managed `Retro-Gamers production auth`, hostname `www.retro-gamers.it` e alias production effettivamente attivo `retro-gamers.vercel.app`; nessun pre-clearance. Dominio apex risponde 308 verso www. Nessuna Secret Key in file/log/chat.
- Supabase progetto `rfozwxtnmttuugvyhakb` / `retro-gamers-comments`: Confirm email ON, anonymous sign-ins OFF. CAPTCHA ancora OFF durante la preparazione, da attivare solo dopo verifica del frontend distribuito.
- SQL `auth-registration-notifications.sql` applicato con transazione via Dashboard. Verifica hosted: RLS=true, records=0, anon/authenticated nessun SELECT/INSERT/UPDATE/DELETE, service_role SELECT/INSERT/UPDATE=true. Nessun backfill, nessuna modifica ad altre tabelle.
- Vincoli hosted verificati: profiles.username UNIQUE, profiles.user_id UNIQUE; user_badges.key PK.
- Rate limit hosted invariati: email 30/h; signup/signin 30/5min per IP; verifiche token 30/5min; refresh 150/5min; intervallo email per utente 60s. IP forwarding OFF. Non ridotti indiscriminatamente: frontend SSR può condividere IP di uscita.
- Vercel progetto `retro-gamers` / `marco-finelli-devs-projects`: Site Key pubblica e flag notifiche=true aggiunti SOLO a Production. CLI attualmente autenticata su altro account, configurazione eseguita dalla sessione browser corretta senza cambiare il link locale.
- 276 test offline PASS, 0 FAIL/skip (incluse due regressioni su duplicati/rollback e SQL isolato); build PASS con configurazione production prevista; diff-check PASS. Warning Vite chunk >500kB noto.
- Le verifiche simulate CAPTCHA non equivalgono alla verifica nativa hosted. Registrazione reale, email e cambio password non certificati da mock; il report finale di rollout deve distinguere gli esiti reali.
- Preview e localhost non sono autorizzati sul widget production: non usare chiavi di test con CAPTCHA production attivo. Per test non-production servono hostname esplicitamente ammessi o ambiente Auth isolato.
- Riferimento comportamento account già esistente: sorgente ufficiale Supabase Auth signup (v2.193.0), metadata non sostituiti su account non confermato: https://github.com/supabase/auth/blob/v2.193.0/internal/api/signup.go . Nessuna deduzione di proprietà basata su timestamp.
