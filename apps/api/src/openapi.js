import { hookEvents } from './hook-subscriptions.js';
import { analyticsOperations, describeAnalytics } from './analytics-contract.js';
// OpenAPI 3.1 BeresKonten, dihasilkan dari registry operasi yang benar-benar
// diimplementasikan router. Jangan menambahkan operasi ke registry sebelum
// route-nya hidup; tes kontrak memeriksa keunikan operationId dan bentuknya.

const op = (method, path, operationId, tag, summary, extra = {}) =>
  ({ method, path, operationId, tag, summary, ...extra });

export const API_OPERATIONS = [
  op('get', '/v1/openapi.json', 'getOpenApi', 'Me', 'Spesifikasi OpenAPI 3.1 ini', { public: true }),
  op('get', '/v1/me', 'getMe', 'Me', 'Identitas API key dan profil pemiliknya'),
  op('get', '/v1/profile', 'getUserProfile', 'Me', 'Profil pengguna pemilik API key'),
  op('patch', '/v1/profile', 'updateUserProfile', 'Me', 'Ubah profil pengguna'),

  op('get', '/v1/profiles', 'listProfiles', 'Profiles', 'Daftar profile (workspace) milik pemilik API key'),
  op('post', '/v1/profiles', 'createProfile', 'Profiles', 'Buat profile; external_id yang sama mengembalikan profile lama', { status: 201 }),
  op('get', '/v1/profiles/{id}', 'getProfile', 'Profiles', 'Ambil profile berdasarkan id atau external_id'),
  op('patch', '/v1/profiles/{id}', 'updateProfile', 'Profiles', 'Ubah nama, warna, zona waktu, atau external_id profile'),
  op('delete', '/v1/profiles/{id}', 'deleteProfile', 'Profiles', 'Hapus profile kosong non-default'),
  op('post', '/v1/profiles/{id}/connect-links', 'createProfileConnectLinks', 'Connect', 'Buat tautan sambung akun untuk profile ini', { status: 201 }),

  op('get', '/v1/connect/redirect-origins', 'listRedirectOrigins', 'Connect', 'Daftar origin redirect yang diizinkan'),
  op('post', '/v1/connect/redirect-origins', 'createRedirectOrigin', 'Connect', 'Daftarkan origin redirect', { status: 201 }),
  op('delete', '/v1/connect/redirect-origins/{id}', 'deleteRedirectOrigin', 'Connect', 'Cabut origin redirect'),
  op('get', '/v1/connect/settings', 'getConnectSettings', 'Connect', 'Pengaturan halaman sambung'),
  op('patch', '/v1/connect/settings', 'updateConnectSettings', 'Connect', 'Ubah brand_name halaman sambung'),

  op('get', '/v1/workspaces', 'listWorkspaces', 'Workspaces', 'Daftar workspace milik pemilik API key'),
  op('post', '/v1/workspaces', 'createWorkspace', 'Workspaces', 'Buat workspace', { status: 201 }),
  op('get', '/v1/workspaces/{id}', 'getWorkspace', 'Workspaces', 'Ambil workspace'),
  op('patch', '/v1/workspaces/{id}', 'updateWorkspace', 'Workspaces', 'Ubah workspace milik sendiri'),
  op('delete', '/v1/workspaces/{id}', 'deleteWorkspace', 'Workspaces', 'Hapus workspace kosong non-default'),
  op('get', '/v1/workspaces/{id}/members', 'listWorkspaceMembers', 'Workspaces', 'Daftar anggota workspace'),
  op('delete', '/v1/workspaces/{id}/members/{memberId}', 'removeWorkspaceMember', 'Workspaces', 'Keluarkan anggota workspace'),
  op('post', '/v1/workspaces/{id}/invites', 'inviteWorkspaceMember', 'Workspaces', 'Undang anggota workspace', { status: 201 }),
  op('delete', '/v1/workspaces/{id}/invites/{inviteId}', 'revokeWorkspaceInvite', 'Workspaces', 'Cabut undangan workspace'),
  op('get', '/v1/workspaces/{id}/posting-times', 'listPostingTimes', 'Workspaces', 'Daftar jam tayang workspace'),
  op('put', '/v1/workspaces/{id}/posting-times', 'replacePostingTimes', 'Workspaces', 'Ganti jam tayang workspace'),
  op('post', '/v1/workspaces/{id}/posting-times', 'addPostingTime', 'Workspaces', 'Tambah jam tayang', { status: 201 }),
  op('delete', '/v1/workspaces/{id}/posting-times/{timeId}', 'deletePostingTime', 'Workspaces', 'Hapus jam tayang'),
  op('get', '/v1/workspaces/{id}/queue/next', 'nextQueueSlot', 'Workspaces', 'Slot antrean berikutnya'),

  op('get', '/v1/accounts', 'listAccounts', 'Accounts', 'Daftar akun sosial terhubung'),
  op('get', '/v1/accounts/{id}', 'getAccount', 'Accounts', 'Ambil satu akun terhubung'),
  op('delete', '/v1/accounts/{id}', 'disconnectAccount', 'Accounts', 'Lepas tujuan lokal. connection_removed menunjukkan penghapusan token terakhir. platform_revoked selalu false, cabut izin di platform asal.'),
  op('get', '/v1/accounts/{id}/quota', 'getAccountQuota', 'Accounts', 'Kuota/batas platform akun'),
  op('get', '/v1/accounts/{id}/move-preview', 'previewAccountMove', 'Accounts', 'Pratinjau data yang ikut dan tertinggal saat akun pindah profile'),
  op('post', '/v1/accounts/{id}/move', 'moveAccount', 'Accounts', 'Pindah akun ke profile lain milik pemilik yang sama'),
  op('post', '/v1/accounts/{id}/activate', 'activateAccount', 'Accounts', 'Aktifkan akun tersuspensi batas paket, opsional mengganti akun aktif lain'),
  op('post', '/v1/accounts/sync-meta', 'syncMetaAccounts', 'Accounts', 'Sinkronkan akun Meta yang sudah terhubung'),
  op('post', '/v1/accounts/sync-threads', 'syncThreadsAccount', 'Accounts', 'Sinkronkan akun Threads yang sudah terhubung'),
  op('post', '/v1/accounts/sync-youtube', 'syncYoutubeAccount', 'Accounts', 'Sinkronkan channel YouTube yang sudah terhubung'),
  op('post', '/v1/accounts/sync-linkedin', 'syncLinkedinAccounts', 'Accounts', 'Sinkronkan akun LinkedIn yang sudah terhubung'),
  op('post', '/v1/accounts/sync-pinterest', 'syncPinterestAccount', 'Accounts', 'Sinkronkan akun Pinterest yang sudah terhubung'),
  op('post', '/v1/accounts/sync-x', 'syncXAccount', 'Accounts', 'Sinkronkan akun X yang sudah terhubung lewat OAuth2 PKCE'),
  op('post', '/v1/accounts/sync-discord', 'syncDiscordAccount', 'Accounts', 'Sinkronkan channel Discord yang dapat diposting bot'),
  op('post', '/v1/accounts/sync-telegram', 'syncTelegramAccount', 'Accounts', 'Validasi ulang bot/chat Telegram destination (getChat/getChatMember)'),

  op('get', '/v1/x/status', 'getXStatus', 'X', 'Status konfigurasi X (belum dikonfigurasi bila X_CLIENT_ID kosong)'),
  op('get', '/v1/x/profile', 'getXProfile', 'X', 'Profil akun X terhubung'),
  op('get', '/v1/x/posts', 'listXPosts', 'X', 'History post akun X sendiri (read berbayar per resource)'),
  op('get', '/v1/x/mentions', 'listXMentions', 'X', 'Mention ke akun X terhubung'),
  op('get', '/v1/x/insights', 'getXInsights', 'X', 'Metrik publik profil/post X sejauh izin resmi'),
  op('get', '/v1/x/quota', 'getXQuota', 'X', 'Kuota, tarif pay-per-use, dan usage X bila bearer app dipasang'),
  op('post', '/v1/x/cost-estimate', 'estimateXCost', 'X', 'Estimasi biaya per post/thread X tanpa pembayaran'),
  op('post', '/v1/x/reply', 'replyXPost', 'X', 'Balas post X (reply ke pihak lain dibatasi aturan self-serve X)'),
  op('get', '/v1/telegram/status', 'getTelegramStatus', 'Telegram', 'Status bot/chat Telegram destination'),
  op('get', '/v1/telegram/history', 'getTelegramHistory', 'Telegram', 'Metadata chat + delivery lokal; Bot API tidak menyediakan history channel umum'),
  op('get', '/v1/telegram/insights', 'getTelegramInsights', 'Telegram', 'Jumlah member + delivery lokal; view post tidak tersedia di Bot API'),
  op('post', '/v1/telegram/reply', 'replyTelegramMessage', 'Telegram', 'Balas pesan di channel/group Telegram destination'),
  op('get', '/v1/discord/status', 'getDiscordStatus', 'Discord', 'Status konfigurasi Discord (belum dikonfigurasi bila app/bot kosong)'),
  op('get', '/v1/discord/profile', 'getDiscordProfile', 'Discord', 'Profil pengguna Discord terhubung'),
  op('get', '/v1/discord/guilds', 'listDiscordGuilds', 'Discord', 'Guild pengguna dan apakah bot sudah masuk'),
  op('get', '/v1/discord/channels', 'listDiscordChannels', 'Discord', 'Channel Discord tersinkron yang dapat diposting bot'),
  op('get', '/v1/discord/posts', 'listDiscordPosts', 'Discord', 'Pesan channel Discord yang dapat dibaca bot'),
  op('get', '/v1/discord/insights', 'getDiscordInsights', 'Discord', 'Member approximasi + reaksi; view guild tidak tersedia resmi'),
  op('post', '/v1/discord/reply', 'replyDiscordMessage', 'Discord', 'Balas pesan di channel Discord destination'),

  op('get', '/v1/connect-links', 'listConnectLinks', 'Connect', 'Daftar tautan sambung'),
  op('post', '/v1/connect-links', 'createConnectLink', 'Connect', 'Buat tautan sambung satu platform', { status: 201 }),
  op('delete', '/v1/connect-links/{id}', 'revokeConnectLink', 'Connect', 'Cabut tautan sambung'),
  op('post', '/v1/connect-links/{id}/revoke', 'revokeConnectLinkPost', 'Connect', 'Cabut tautan sambung'),

  op('get', '/v1/destinations', 'listDestinations', 'Accounts', 'Daftar destination posting'),
  op('post', '/v1/destinations', 'createDestination', 'Accounts', 'Buat destination manual', { status: 201 }),
  op('get', '/v1/destinations/{id}', 'getDestination', 'Accounts', 'Ambil destination'),
  op('delete', '/v1/destinations/{id}', 'deleteDestination', 'Accounts', 'Hapus destination'),
  op('post', '/v1/destinations/{id}/test', 'testDestination', 'Accounts', 'Uji destination'),

  op('get', '/v1/posts', 'listPosts', 'Posts', 'Daftar post dengan filter status/akun/rentang dan cursor'),
  op('post', '/v1/posts', 'createPost', 'Posts', 'Buat post dari text/content, destination_ids atau targets, media_url/media_ids/media_urls', { status: 201 }),
  op('get', '/v1/posts/counts', 'countScheduledPosts', 'Posts', 'Hitung post terjadwal total dan per akun'),
  op('post', '/v1/posts/cancel-scheduled', 'cancelScheduledPosts', 'Posts', 'Keluarkan satu akun dari post terjadwalnya'),
  op('post', '/v1/posts/import-csv', 'importPostsCsv', 'Posts', 'Impor post dari CSV'),
  op('get', '/v1/posts/{id}', 'getPost', 'Posts', 'Ambil post'),
  op('patch', '/v1/posts/{id}', 'updatePost', 'Posts', 'Ubah draf/terjadwal/gagal; edit gagal mengirim ulang target gagal'),
  op('delete', '/v1/posts/{id}', 'deletePost', 'Posts', 'Hapus post, atau batalkan akun terpilih dengan account_ids'),
  op('post', '/v1/posts/{id}/schedule', 'schedulePost', 'Posts', 'Jadwalkan post'),
  op('post', '/v1/posts/{id}/publish-now', 'publishPostNow', 'Posts', 'Terbitkan post sekarang'),
  op('post', '/v1/posts/{id}/cancel', 'cancelPost', 'Posts', 'Batalkan post terjadwal'),
  op('post', '/v1/posts/{id}/retry', 'retryPost', 'Posts', 'Coba lagi target gagal yang aman diulang'),
  op('post', '/v1/posts/{id}/remove', 'removePost', 'Posts', 'Hapus post selesai dari riwayat'),
  op('get', '/v1/calendar', 'getCalendar', 'Posts', 'Post dalam rentang kalender'),
  op('get', '/v1/deliveries', 'listDeliveries', 'Posts', 'Daftar delivery per destination'),
  op('post', '/v1/deliveries/{id}/retry', 'retryDelivery', 'Posts', 'Ulang delivery gagal yang aman diulang'),
  op('post', '/v1/deliveries/{id}/mark-done', 'markDeliveryDone', 'Posts', 'Tandai delivery manual selesai'),

  op('get', '/v1/media', 'listMedia', 'Media', 'Daftar pustaka media'),
  op('post', '/v1/media', 'uploadMedia', 'Media', 'Unggah media multipart (butuh R2 aktif) atau daftarkan dari URL JSON', { status: 201 }),
  op('post', '/v1/media/upload', 'uploadMediaFile', 'Media', 'Unggah media multipart (butuh penyimpanan R2 aktif)', { status: 201 }),
  op('post', '/v1/media/from-url', 'createMediaFromUrl', 'Media', 'Daftarkan media dari URL publik tanpa menyalin byte', { status: 201 }),
  op('get', '/v1/media/usage', 'getMediaUsage', 'Media', 'Pemakaian dan kuota media pemilik API key'),
  op('post', '/v1/media/bulk-delete', 'bulkDeleteMedia', 'Media', 'Hapus banyak media; yang masih dipakai post aktif dilewati dan dilaporkan'),
  op('post', '/v1/media/uploads', 'createMediaUploadSession', 'Media', 'Sesi upload presigned/chunked (belum aktif; menjawab 503 jujur)'),
  op('put', '/v1/media/{id}/parts/{part}', 'uploadMediaPart', 'Media', 'Kirim part upload chunked (belum aktif; menjawab 503 jujur)'),
  op('post', '/v1/media/{id}/complete', 'completeMediaUpload', 'Media', 'Selesaikan upload chunked (belum aktif; menjawab 503 jujur)'),
  op('get', '/v1/media/{id}', 'getMedia', 'Media', 'Ambil metadata media'),
  op('patch', '/v1/media/{id}', 'updateMedia', 'Media', 'Ubah alt_text, filename, width, atau height media'),
  op('delete', '/v1/media/{id}', 'deleteMedia', 'Media', 'Hapus media yang tidak dipakai post aktif'),

  op('get', '/v1/comments', 'listComments', 'Comments', 'Daftar komentar terpadu dari state lokal hasil sinkronisasi; filter account_id/account_ids, platform, post_id, platform_post_id, reply_status, sort, limit, cursor. Dengan parameter platform/destination_id/media_id mengembalikan bacaan live lama'),
  op('get', '/v1/comments/counts', 'countOpenComments', 'Comments', 'Hitung komentar belum dibalas dari state lokal sinkronisasi terakhir'),
  op('get', '/v1/comments/{id}', 'getComment', 'Comments', 'Ambil satu komentar terpadu'),
  op('patch', '/v1/comments/{id}', 'updateComment', 'Comments', 'Ubah reply_status komentar: unreplied, replied, atau ignored'),
  op('post', '/v1/comments/{id}/reply', 'replyToComment', 'Comments', 'Balas komentar di platform lalu tandai replied'),
  op('post', '/v1/comments/{id}/hide', 'hideComment', 'Comments', 'Sembunyikan/tampilkan komentar Facebook, Instagram, Threads (manage_reply), atau YouTube (moderasi resmi)'),
  op('post', '/v1/comments/{id}/like', 'likeComment', 'Comments', 'Sukai/batal sukai komentar Facebook'),
  op('post', '/v1/comments/resolve', 'resolveComments', 'Comments', 'Tandai komentar terpilih selesai tanpa membalas'),
  op('post', '/v1/comments/resolve-all', 'resolveAllComments', 'Comments', 'Tandai semua komentar terbuka selesai tanpa membalas'),
  op('post', '/v1/comments/sync', 'syncComments', 'Comments', 'Baca komentar terbaru dari platform terhubung ke state lokal'),
  op('get', '/v1/comments/sync', 'getCommentSync', 'Comments', 'Status sinkronisasi komentar terakhir'),
  op('post', '/v1/comments/reply', 'replyComment', 'Comments', 'Balas komentar di platform (jalur lama per platform)'),
  op('get', '/v1/inbox', 'listInbox', 'Inbox', 'Daftar percakapan DM Meta (bacaan live lama)'),
  op('post', '/v1/inbox/send', 'sendInboxMessage', 'Inbox', 'Kirim DM Meta dalam jendela platform (jalur lama)'),
  op('get', '/v1/inbox/conversations', 'listConversations', 'Inbox', 'Daftar percakapan DM terpadu; refresh dari Meta kecuali refresh=false, filter account_id/account_ids, platform, status, q, limit, cursor'),
  op('post', '/v1/inbox/conversations/resolve', 'resolveConversations', 'Inbox', 'Tandai percakapan terpilih selesai'),
  op('get', '/v1/inbox/conversations/{id}', 'getConversation', 'Inbox', 'Ambil satu percakapan DM'),
  op('patch', '/v1/inbox/conversations/{id}', 'updateConversation', 'Inbox', 'Ubah status percakapan (open/done) dan/atau tandai sudah dibaca'),
  op('get', '/v1/inbox/conversations/{id}/messages', 'listDmMessages', 'Inbox', 'Daftar pesan satu percakapan'),
  op('post', '/v1/inbox/conversations/{id}/messages', 'sendDm', 'Inbox', 'Kirim DM; dukung Idempotency-Key, hasil tidak jelas ditandai unknown', { status: 201 }),
  op('post', '/v1/inbox/conversations/{id}/typing', 'setDmTyping', 'Inbox', 'Tampilkan indikator mengetik ke pelanggan Meta'),
  op('post', '/v1/inbox/messages/{id}/retry', 'retryDm', 'Inbox', 'Kirim ulang DM berstatus failed; unknown ditolak'),
  op('post', '/v1/inbox/messages/{id}/react', 'reactToDm', 'Inbox', 'Reaksi DM Meta resmi (sender_action react/unreact); body reaction atau remove:true'),
  op('get', '/v1/inbox/messages/{id}/attachments/{index}', 'getDmAttachment', 'Inbox', 'Unduh lampiran pelanggan lewat redirect ke CDN platform'),
  op('get', '/v1/accounts/{id}/tiktok/creator-info', 'getTikTokCreatorInfo', 'TikTok', 'Info kreator dan opsi privasi resmi'),
  op('get', '/v1/accounts/{id}/tiktok/publishing-limit', 'getTikTokPublishingLimit', 'TikTok', 'Batas durasi, privasi, dan status audit'),
  op('post', '/v1/accounts/{id}/tiktok/upload-video', 'uploadTikTokVideo', 'TikTok', 'Upload video langsung FILE_UPLOAD tanpa R2, multipart maks 64 MB', { status: 201 }),
  op('get', '/v1/accounts/{id}/tiktok/music', 'getTikTokMusic', 'TikTok', 'Kemampuan musik resmi'),
  op('get', '/v1/accounts/{id}/tiktok/videos', 'listTikTokVideos', 'TikTok', 'Riwayat video resmi'),
  op('get', '/v1/accounts/{id}/tiktok/videos/{videoId}', 'getTikTokVideo', 'TikTok', 'Satu video dan insight resmi'),
  op('get', '/v1/accounts/{id}/tiktok/publish-status/{publishId}', 'getTikTokPublishStatus', 'TikTok', 'Status publish dan keamanan retry'),
  op('get', '/v1/accounts/{id}/tiktok/audience', 'getTikTokAudience', 'TikTok', 'Statistik akun resmi'),
  op('get', '/v1/accounts/{id}/tiktok/insight-history', 'getTikTokInsightHistory', 'TikTok', 'Snapshot harian statistik resmi dan delta 400 hari'),
  op('get', '/v1/accounts/{id}/tiktok/comments', 'listTikTokComments', 'TikTok', 'Komentar resmi bila izin tersedia'),
  op('get', '/v1/accounts/{id}/best-times', 'getAccountBestTimes', 'Platform', 'Jam terbaik TikTok/Instagram/Facebook/Threads/YouTube/LinkedIn/Pinterest dari riwayat resmi, skor, sampel, dan confidence'),
  op('get', '/v1/accounts/{id}/history', 'getAccountHistory', 'Platform', 'Riwayat post TikTok/Instagram/Facebook/Threads/YouTube/LinkedIn/Pinterest dengan asal eksternal atau BeresKonten'),
  op('get', '/v1/accounts/{id}/posts', 'listAccountPlatformPosts', 'Platform', 'Post platform per akun TikTok/Instagram/Facebook/Threads/YouTube/LinkedIn/Pinterest dengan engagement rate'),
  op('get', '/v1/accounts/{id}/posts/{postId}', 'getAccountPlatformPost', 'Platform', 'Satu post platform dan metrik resmi'),
  op('get', '/v1/accounts/{id}/posts/{postId}/media', 'getAccountPlatformPostMedia', 'Platform', 'Media, cover, dan share resmi; file asli tidak dikarang'),
  op('get', '/v1/accounts/{id}/publishing-limit', 'getAccountPublishingLimit', 'Platform', 'Batas/kuota terbit resmi per akun; YouTube/Facebook tanpa sisa resmi dilaporkan jujur plus hitungan lokal'),
  op('get', '/v1/accounts/{id}/stories', 'listAccountStories', 'Instagram', 'Story Instagram aktif 24 jam dari API resmi'),
  op('get', '/v1/platform-posts', 'listPlatformPosts', 'Platform', 'Post eksternal dan BeresKonten TikTok/Instagram/Facebook/Threads/YouTube/LinkedIn/Pinterest untuk kalender, dedupe, filter platform dan tanggal'),
  op('get', '/v1/instagram/stories', 'listInstagramStories', 'Instagram', 'Story Instagram aktif 24 jam'),
  op('get', '/v1/instagram/story-insights', 'getInstagramStoryInsights', 'Instagram', 'Insight story selama story hidup; metrik story resmi'),
  op('get', '/v1/facebook/profile', 'getFacebookProfile', 'Facebook', 'Profil Fanspage terhubung'),
  op('get', '/v1/facebook/posts', 'listFacebookPosts', 'Facebook', 'Post Fanspage ternormalisasi dengan cursor'),
  op('get', '/v1/facebook/insights', 'getFacebookInsights', 'Facebook', 'Insight Fanspage metrik resmi terkini'),
  op('get', '/v1/facebook/quota', 'getFacebookQuota', 'Facebook', 'Pemakaian aplikasi/use-case Meta dan hitungan lokal; sisa kuota Page tidak dibuka'),
  op('get', '/v1/facebook/comments', 'listFacebookComments', 'Facebook', 'Komentar Fanspage per post atau post terbaru'),
  op('post', '/v1/facebook/reply', 'replyFacebookComment', 'Facebook', 'Balas komentar Fanspage'),
  op('get', '/v1/accounts/{id}/boards', 'listAccountBoards', 'Pinterest', 'Board Pinterest akun ini plus status boards:write'),
  op('post', '/v1/accounts/{id}/boards', 'createAccountBoard', 'Pinterest', 'Buat board Pinterest; hanya bila PINTEREST_ENABLE_BOARDS_WRITE=1 dan grant boards:write ada', { status: 201 }),
  op('get', '/v1/linkedin/profile', 'getLinkedinProfile', 'LinkedIn', 'Profil LinkedIn terhubung'),
  op('get', '/v1/linkedin/posts', 'listLinkedinPosts', 'LinkedIn', 'Daftar post LinkedIn tujuan (r_member_social terbatas atau r_organization_social Page)'),
  op('get', '/v1/linkedin/posts/{postId}', 'getLinkedinPost', 'LinkedIn', 'Satu post LinkedIn berdasarkan URN'),
  op('get', '/v1/linkedin/insights', 'getLinkedinInsights', 'LinkedIn', 'Statistik Page atau ringkasan suka/komentar satu post; profil pribadi tidak punya analytics terbuka'),
  op('get', '/v1/linkedin/publishing-limit', 'getLinkedinPublishingLimit', 'LinkedIn', 'Status konfigurasi/scope/batas LinkedIn, kuota null'),
  op('get', '/v1/linkedin/audience', 'getLinkedinAudience', 'LinkedIn', 'Statistik follower/share Page; profil pribadi tidak tersedia'),
  op('get', '/v1/linkedin/comments', 'listLinkedinOrganizationComments', 'LinkedIn', 'Komentar organisasi resmi satu post (post_id wajib, r_organization_social_feed)'),
  op('post', '/v1/linkedin/comments', 'createLinkedinOrganizationComment', 'LinkedIn', 'Komentar/balasan sebagai Page organisasi (w_organization_social_feed)', { status: 201 }),
  op('get', '/v1/pinterest/profile', 'getPinterestProfile', 'Pinterest', 'Profil Pinterest terhubung'),
  op('get', '/v1/pinterest/boards', 'listPinterestBoards', 'Pinterest', 'Daftar board plus status boards:write'),
  op('post', '/v1/pinterest/boards', 'createPinterestBoard', 'Pinterest', 'Buat board; hanya bila konfigurasi dan grant boards:write mengizinkan', { status: 201 }),
  op('get', '/v1/pinterest/pins', 'listPinterestPins', 'Pinterest', 'Daftar Pin board tujuan'),
  op('get', '/v1/pinterest/pins/{pinId}', 'getPinterestPin', 'Pinterest', 'Satu Pin Pinterest'),
  op('get', '/v1/pinterest/insights', 'getPinterestInsights', 'Pinterest', 'Analytics akun bisnis atau satu Pin'),
  op('get', '/v1/pinterest/publishing-limit', 'getPinterestPublishingLimit', 'Pinterest', 'Status konfigurasi/scope/tier/batas Pinterest, kuota null'),
  op('get', '/v1/pinterest/audience', 'getPinterestAudience', 'Pinterest', 'Follower/monthly views + analytics resmi; demografi tidak dibuka'),
  op('post', '/v1/pinterest/affiliate-pins', 'createPinterestAffiliatePin', 'Pinterest', 'Draf/jadwal Pin affiliate Shopee dengan disclosure otomatis', { status: 201 }),
  op('get', '/v1/tiktok/creators/lookup', 'lookupTikTokCreator', 'TikTok', 'Lookup kreator TikTok One; 503 jujur sebelum akses Partner Manager tersedia'),
  op('get', '/v1/accounts/{id}/tiktok-business/status', 'getTikTokBusinessStatus', 'TikTok', 'Status konfigurasi dan koneksi TikTok Business'),
  op('delete', '/v1/accounts/{id}/tiktok-business/status', 'disconnectTikTokBusiness', 'TikTok', 'Putuskan dan cabut token TikTok Business'),
  op('get', '/v1/accounts/{id}/tiktok-business/comments', 'listTikTokBusinessComments', 'TikTok', 'Komentar video TikTok lewat Accounts API; video_id wajib'),
  op('post', '/v1/accounts/{id}/tiktok-business/comments/reply', 'replyTikTokBusinessComment', 'TikTok', 'Balas komentar TikTok lewat Accounts API'),
  op('post', '/v1/accounts/{id}/tiktok-business/comments/like', 'likeTikTokBusinessComment', 'TikTok', 'Sukai atau batal sukai komentar TikTok'),
  op('post', '/v1/accounts/{id}/tiktok-business/comments/hide', 'hideTikTokBusinessComment', 'TikTok', 'Sembunyikan atau tampilkan komentar TikTok'),
  op('delete', '/v1/accounts/{id}/tiktok-business/comments/delete', 'deleteTikTokBusinessComment', 'TikTok', 'Hapus komentar milik akun TikTok'),
  op('get', '/v1/accounts/{id}/tiktok-business/insights/account', 'getTikTokBusinessAccountInsights', 'TikTok', 'Insight akun TikTok Business'),
  op('get', '/v1/accounts/{id}/tiktok-business/insights/videos', 'getTikTokBusinessVideoInsights', 'TikTok', 'Insight video TikTok Business'),
  op('get', '/v1/accounts/{id}/tiktok-business/audience', 'getTikTokBusinessAudience', 'TikTok', 'Demografi follower TikTok Business'),
  op('post', '/v1/accounts/{id}/tiktok-business/webhook/subscribe', 'subscribeTikTokBusinessWebhook', 'TikTok', 'Daftarkan webhook comment.update TikTok Business'),
  op('get', '/v1/shopee-seller/status', 'getShopeeSellerStatus', 'Shopee Seller', 'Status konfigurasi Partner App dan toko tersambung'),
  op('get', '/v1/shopee-seller/shops', 'listShopeeSellerShops', 'Shopee Seller', 'Daftar toko Shopee Seller tersambung'),
  op('delete', '/v1/shopee-seller/shops/{id}', 'disconnectShopeeSellerShop', 'Shopee Seller', 'Hapus token lokal toko Shopee Seller'),
  op('post', '/v1/shopee-seller/shops/{id}/refresh', 'refreshShopeeSellerToken', 'Shopee Seller', 'Perbarui access token toko Shopee Seller'),
  op('get', '/v1/shopee-seller/shops/{id}/shop/info', 'shopeeSellerShopInfo', 'Shopee Seller', 'Info toko lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/shop/profile', 'shopeeSellerShopProfile', 'Shopee Seller', 'Profil toko lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/products/list', 'shopeeSellerProductsList', 'Shopee Seller', 'Daftar produk lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/products/detail', 'shopeeSellerProductsDetail', 'Shopee Seller', 'Detail produk lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/products/extra', 'shopeeSellerProductsExtra', 'Shopee Seller', 'Info tambahan produk lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/products/models', 'shopeeSellerProductsModels', 'Shopee Seller', 'Model produk lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/products/search', 'shopeeSellerProductsSearch', 'Shopee Seller', 'Cari produk lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/products/add', 'shopeeSellerProductsAdd', 'Shopee Seller', 'Tambah produk lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/products/update', 'shopeeSellerProductsUpdate', 'Shopee Seller', 'Ubah produk lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/products/delete', 'shopeeSellerProductsDelete', 'Shopee Seller', 'Hapus produk lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/products/unlist', 'shopeeSellerProductsUnlist', 'Shopee Seller', 'Tampilkan atau sembunyikan produk lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/products/stock', 'shopeeSellerProductsStock', 'Shopee Seller', 'Ubah stok lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/products/price', 'shopeeSellerProductsPrice', 'Shopee Seller', 'Ubah harga lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/orders/list', 'shopeeSellerOrdersList', 'Shopee Seller', 'Daftar order lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/orders/detail', 'shopeeSellerOrdersDetail', 'Shopee Seller', 'Detail order lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/orders/shipment-list', 'shopeeSellerOrdersShipmentList', 'Shopee Seller', 'Daftar pengiriman lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/orders/cancel', 'shopeeSellerOrdersCancel', 'Shopee Seller', 'Batalkan order lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/orders/note', 'shopeeSellerOrdersNote', 'Shopee Seller', 'Catatan order lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/logistics/channels', 'shopeeSellerLogisticsChannels', 'Shopee Seller', 'Kanal logistik lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/logistics/addresses', 'shopeeSellerLogisticsAddresses', 'Shopee Seller', 'Alamat logistik lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/logistics/shipping-parameter', 'shopeeSellerLogisticsShippingParameter', 'Shopee Seller', 'Parameter pengiriman lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/logistics/ship', 'shopeeSellerLogisticsShip', 'Shopee Seller', 'Atur pengiriman lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/logistics/tracking-number', 'shopeeSellerLogisticsTrackingNumber', 'Shopee Seller', 'Nomor resi lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/logistics/tracking-info', 'shopeeSellerLogisticsTrackingInfo', 'Shopee Seller', 'Info pelacakan lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/logistics/document-parameter', 'shopeeSellerLogisticsDocumentParameter', 'Shopee Seller', 'Parameter dokumen pengiriman lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/logistics/document-create', 'shopeeSellerLogisticsDocumentCreate', 'Shopee Seller', 'Buat dokumen pengiriman lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/logistics/document-result', 'shopeeSellerLogisticsDocumentResult', 'Shopee Seller', 'Hasil dokumen pengiriman lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/logistics/document-download', 'shopeeSellerLogisticsDocumentDownload', 'Shopee Seller', 'Unduh dokumen pengiriman lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/payment/escrow-detail', 'shopeeSellerPaymentEscrowDetail', 'Shopee Seller', 'Detail escrow order lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/payment/escrow-list', 'shopeeSellerPaymentEscrowList', 'Shopee Seller', 'Daftar escrow lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/payment/payout-detail', 'shopeeSellerPaymentPayoutDetail', 'Shopee Seller', 'Detail payout lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/payment/wallet-transactions', 'shopeeSellerPaymentWalletTransactions', 'Shopee Seller', 'Transaksi dompet lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/payment/methods', 'shopeeSellerPaymentMethods', 'Shopee Seller', 'Metode pembayaran lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/discounts/list', 'shopeeSellerDiscountsList', 'Shopee Seller', 'Daftar diskon lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/discounts/detail', 'shopeeSellerDiscountsDetail', 'Shopee Seller', 'Detail diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/add', 'shopeeSellerDiscountsAdd', 'Shopee Seller', 'Buat diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/add-item', 'shopeeSellerDiscountsAddItem', 'Shopee Seller', 'Tambah item diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/update', 'shopeeSellerDiscountsUpdate', 'Shopee Seller', 'Ubah diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/update-item', 'shopeeSellerDiscountsUpdateItem', 'Shopee Seller', 'Ubah item diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/delete', 'shopeeSellerDiscountsDelete', 'Shopee Seller', 'Hapus diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/delete-item', 'shopeeSellerDiscountsDeleteItem', 'Shopee Seller', 'Hapus item diskon lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/discounts/end', 'shopeeSellerDiscountsEnd', 'Shopee Seller', 'Akhiri diskon lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/returns/list', 'shopeeSellerReturnsList', 'Shopee Seller', 'Daftar retur lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/shops/{id}/returns/detail', 'shopeeSellerReturnsDetail', 'Shopee Seller', 'Detail retur lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/returns/confirm', 'shopeeSellerReturnsConfirm', 'Shopee Seller', 'Konfirmasi retur lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/returns/dispute', 'shopeeSellerReturnsDispute', 'Shopee Seller', 'Sanggah retur lewat Open Platform API v2'),
  op('post', '/v1/shopee-seller/shops/{id}/returns/accept-offer', 'shopeeSellerReturnsAcceptOffer', 'Shopee Seller', 'Terima tawaran retur lewat Open Platform API v2'),
  op('get', '/v1/shopee-seller/chat/status', 'getShopeeSellerChatStatus', 'Shopee Seller Chat', 'Status izin Chat API dan Webchat Push'),
  op('get', '/v1/shopee-seller/shops/{id}/chat/conversations', 'listShopeeSellerChatConversations', 'Shopee Seller Chat', 'Daftar percakapan pembeli; sync=false membaca inbox lokal'),
  op('get', '/v1/shopee-seller/shops/{id}/chat/conversations/{conversationId}/messages', 'listShopeeSellerChatMessages', 'Shopee Seller Chat', 'Pesan satu percakapan pembeli'),
  op('post', '/v1/shopee-seller/shops/{id}/chat/send', 'sendShopeeSellerChatMessage', 'Shopee Seller Chat', 'Kirim teks gambar kartu produk atau kartu order dengan persetujuan manusia'),
  op('get', '/v1/shopee-seller/shops/{id}/chat/drafts', 'listShopeeSellerChatDrafts', 'Shopee Seller Chat', 'Daftar draf balasan otomasi'),
  op('post', '/v1/shopee-seller/shops/{id}/chat/drafts', 'createShopeeSellerChatDraft', 'Shopee Seller Chat', 'Buat draf balasan yang wajib disetujui manusia', { status: 201 }),
  op('post', '/v1/shopee-seller/shops/{id}/chat/drafts/{draftId}/approve', 'approveShopeeSellerChatDraft', 'Shopee Seller Chat', 'Setujui dan kirim draf balasan'),
  op('post', '/v1/shopee-seller/shops/{id}/chat/drafts/{draftId}/reject', 'rejectShopeeSellerChatDraft', 'Shopee Seller Chat', 'Tolak draf balasan'),
  op('get', '/v1/replies/{id}', 'getReply', 'Inbox', 'Status balasan keluar DM/otomasi dari state lokal'),
  op('get', '/v1/accounts/{id}/contacts/{platformId}', 'getInstagramContact', 'Inbox', 'Kontak Instagram dari percakapan DM tersinkronisasi'),
  op('get', '/v1/inbox/saved-replies', 'listSavedReplies', 'Inbox', 'Daftar saved replies pemilik API key'),
  op('post', '/v1/inbox/saved-replies', 'createSavedReply', 'Inbox', 'Buat saved reply', { status: 201 }),
  op('put', '/v1/inbox/saved-replies/{id}', 'updateSavedReply', 'Inbox', 'Ubah saved reply'),
  op('delete', '/v1/inbox/saved-replies/{id}', 'deleteSavedReply', 'Inbox', 'Hapus saved reply'),

  ...analyticsOperations,
  op('get', '/v1/insights/best-times', 'getBestTimes', 'Insights', 'Jam tayang workspace'),

  op('get', '/v1/ideas', 'listIdeas', 'Ideas', 'Daftar ide'),
  op('get', '/v1/ideas/board', 'getIdeaBoard', 'Ideas', 'Papan ide per kolom'),
  op('get', '/v1/ideas/{id}', 'getIdea', 'Ideas', 'Ambil satu ide'),
  op('post', '/v1/ideas', 'createIdea', 'Ideas', 'Buat ide', { status: 201 }),
  op('patch', '/v1/ideas/{id}', 'updateIdea', 'Ideas', 'Ubah ide'),
  op('delete', '/v1/ideas/{id}', 'deleteIdea', 'Ideas', 'Hapus ide'),
  op('post', '/v1/ideas/{id}/move', 'moveIdea', 'Ideas', 'Pindah ide antar kolom'),
  op('post', '/v1/ideas/{id}/to-post', 'ideaToPost', 'Ideas', 'Ubah ide menjadi post', { status: 201 }),
  op('get', '/v1/idea-columns', 'listIdeaColumns', 'Ideas', 'Daftar kolom ide'),
  op('post', '/v1/idea-columns', 'createIdeaColumn', 'Ideas', 'Buat kolom ide', { status: 201 }),
  op('patch', '/v1/idea-columns/{id}', 'updateIdeaColumn', 'Ideas', 'Ubah kolom ide'),
  op('delete', '/v1/idea-columns/{id}', 'deleteIdeaColumn', 'Ideas', 'Hapus kolom ide'),

  op('get', '/v1/links', 'listLinks', 'Links', 'Daftar tautan singkat'),
  op('get', '/v1/links/{id}', 'getLink', 'Links', 'Ambil satu tautan singkat'),
  op('post', '/v1/links', 'createLink', 'Links', 'Buat tautan singkat', { status: 201 }),
  op('patch', '/v1/links/{id}', 'updateLink', 'Links', 'Ubah tautan singkat'),
  op('delete', '/v1/links/{id}', 'deleteLink', 'Links', 'Hapus tautan singkat'),
  op('get', '/v1/links/{id}/stats', 'getLinkStats', 'Links', 'Statistik klik tautan singkat'),

  op('get', '/v1/automations', 'listAutomations', 'Automations', 'Daftar aturan otomasi komentar ke DM'),
  op('get', '/v1/automations/{id}', 'getAutomation', 'Automations', 'Ambil satu aturan otomasi'),
  op('get', '/v1/automations/{id}/runs', 'listAutomationRunsById', 'Automations', 'Riwayat satu aturan otomasi'),
  op('post', '/v1/automations', 'createAutomation', 'Automations', 'Buat aturan otomasi', { status: 201 }),
  op('patch', '/v1/automations/{id}', 'updateAutomation', 'Automations', 'Ubah aturan otomasi'),
  op('delete', '/v1/automations/{id}', 'deleteAutomation', 'Automations', 'Hapus aturan otomasi'),
  op('post', '/v1/automations/run', 'runAutomations', 'Automations', 'Jalankan polling otomasi sekarang'),
  op('get', '/v1/automations/status', 'getAutomationStatus', 'Automations', 'Status otomasi dan webhook Meta'),
  op('get', '/v1/automations/runs', 'listAutomationRuns', 'Automations', 'Riwayat jalannya otomasi'),
  op('post', '/v1/automations/test', 'testAutomation', 'Automations', 'Uji aturan otomasi tanpa mengirim'),
  op('post', '/v1/automations/subscribe-webhook', 'subscribeAutomationWebhook', 'Automations', 'Subscribe Fanspage ke webhook Meta'),

  op('get', '/v1/webhooks', 'listWebhooks', 'Webhooks', 'Daftar webhook keluar (host tersamar)'),
  op('post', '/v1/webhooks', 'createWebhook', 'Webhooks', 'Daftarkan webhook keluar', { status: 201 }),
  op('get', '/v1/webhooks/{id}', 'getWebhook', 'Webhooks', 'Konfigurasi tanpa alamat lengkap dan secret'),
  op('patch', '/v1/webhooks/{id}', 'updateWebhook', 'Webhooks', 'Ubah langganan, status atau tujuan webhook'),
  op('get', '/v1/webhooks/{id}/deliveries', 'listWebhookDeliveries', 'Webhooks', 'Status dan percobaan pengiriman per endpoint'),
  op('post', '/v1/webhooks/{id}/deliveries/{deliveryId}/resend', 'resendWebhookDelivery', 'Webhooks', 'Antrekan ulang penolakan yang aman dengan ID sama', { status:202 }),
  op('post', '/v1/webhooks/{id}/test', 'testWebhook', 'Webhooks', 'Antrekan webhook.test untuk endpoint aktif', { status:202 }),
  op('delete', '/v1/webhooks/{id}', 'deleteWebhook', 'Webhooks', 'Cabut webhook keluar'),

  op('get', '/v1/api-keys', 'listApiKeys', 'Me', 'Daftar API key milik sendiri'),
  op('post', '/v1/api-keys', 'createApiKey', 'Me', 'Buat API key baru', { status: 201 }),
  op('delete', '/v1/api-keys/{id}', 'revokeApiKey', 'Me', 'Cabut API key'),
];

const errorResponse = (description) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

function parametersFor(path) {
  return [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
    name: m[1], in: 'path', required: true,
    schema: { type: 'string', minLength: 1, maxLength: 128 },
  }));
}

const REQUEST_SCHEMAS = {
  createProfile: { $ref: '#/components/schemas/ProfileCreate' },
  updateProfile: { $ref: '#/components/schemas/ProfileUpdate' },
  createWorkspace: { $ref: '#/components/schemas/ProfileCreate' },
  updateWorkspace: { $ref: '#/components/schemas/ProfileUpdate' },
  createProfileConnectLinks: { $ref: '#/components/schemas/ProfileConnectLinkCreate' },
  createConnectLink: { $ref: '#/components/schemas/ConnectLinkCreate' },
  createRedirectOrigin: { $ref: '#/components/schemas/RedirectOriginCreate' },
  updateConnectSettings: { $ref: '#/components/schemas/ConnectSettings' },
  createMediaFromUrl: { $ref: '#/components/schemas/MediaFromUrlCreate' },
  updateMedia: { $ref: '#/components/schemas/MediaUpdate' },
  bulkDeleteMedia: { $ref: '#/components/schemas/MediaBulkDelete' },
  createMediaUploadSession: { $ref: '#/components/schemas/MediaUploadSessionCreate' },
  completeMediaUpload: { $ref: '#/components/schemas/MediaUploadComplete' },
};

const MEDIA_MULTIPART_OPERATIONS = new Set(['uploadMedia', 'uploadMediaFile']);

export function buildOpenApi(origin = 'https://bereskonten.pages.dev') {
  const paths = {};
  for (const operation of API_OPERATIONS) {
    paths[operation.path] = paths[operation.path] || {};
    const write = !['get', 'head'].includes(operation.method);
    const success = operation.status || 200;
    const entry = {
      operationId: operation.operationId,
      tags: [operation.tag],
      summary: operation.summary,
      parameters: parametersFor(operation.path),
      responses: {
        [success]: {
          description: 'Berhasil',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } },
        },
        400: errorResponse('Permintaan tidak valid'),
        401: errorResponse('API key tidak ada atau tidak benar'),
        403: errorResponse('Paket, scope, atau role tidak mengizinkan'),
        404: errorResponse('Data tidak ditemukan atau bukan milik pemanggil'),
        409: errorResponse('Konflik status data'),
        422: errorResponse('Permintaan valid tetapi tidak bisa diproses'),
        429: errorResponse('Terlalu banyak permintaan'),
      },
    };
    if (!operation.public) entry.security = [{ bearerAuth: [] }];
    if (operation.operationId === 'listProfiles') {
      entry.parameters.push(
        { name: 'external_id', in: 'query', schema: { type: 'string', maxLength: 128 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        { name: 'cursor', in: 'query', schema: { type: 'string', maxLength: 512 } },
      );
    }
    if (operation.tag === 'Media') {
      entry.responses[413] = errorResponse('File atau kuota media melebihi batas paket');
      entry.responses[415] = errorResponse('Tipe file media tidak didukung');
      entry.responses[503] = errorResponse('Penyimpanan media R2 atau upload chunked belum aktif');
    }
    if (operation.operationId === 'listMedia') {
      entry.parameters.push(
        { name: 'workspace_id', in: 'query', schema: { type: 'string', maxLength: 128 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
        { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
      );
    }
    if (operation.operationId === 'getMediaUsage') {
      entry.parameters.push(
        { name: 'workspace_id', in: 'query', schema: { type: 'string', maxLength: 128 } },
      );
    }
    if (write && operation.method !== 'delete') {
      if (MEDIA_MULTIPART_OPERATIONS.has(operation.operationId)) {
        entry.requestBody = {
          required: true,
          content: {
            'multipart/form-data': { schema: { $ref: '#/components/schemas/MediaUploadForm' } },
            ...(operation.operationId === 'uploadMedia'
              ? { 'application/json': { schema: { $ref: '#/components/schemas/MediaFromUrlCreate' } } }
              : {}),
          },
        };
      } else if (operation.operationId === 'uploadMediaPart') {
        entry.requestBody = {
          required: true,
          content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
        };
      } else {
        entry.requestBody = {
          required: operation.method !== 'post' || !/revoke|schedule|publish|cancel|retry|mark|run|sync|test|subscribe/.test(operation.operationId),
          content: {
            'application/json': {
              schema: REQUEST_SCHEMAS[operation.operationId]
                || { type: 'object', additionalProperties: true },
            },
          },
        };
      }
    }
    if (operation.tag === 'Webhooks') describeWebhook(operation,entry);
    if (operation.operationId === 'createProfileConnectLinks') {
      entry['x-api-key-scope']='write';
      entry.responses[201].content['application/json'].schema = { type:'object',properties:{ data:{
        type:'object',properties:{
          profile_id:{type:'string'}, brand_name:{type:['string','null']}, expires_at:{type:'string',format:'date-time'},
          start_urls:{type:'object',additionalProperties:{type:'string',format:'uri'}},
          links:{type:'array',items:{type:'object'}},errors:{type:'array',items:{type:'object'}},
        },
      } } };
      entry.responses[503]=errorResponse('Konfigurasi layanan belum siap');
    }
    describeAnalytics(operation,entry);
    paths[operation.path][operation.method] = entry;
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'BeresKonten API',
      version: '0.3.0',
      description: 'API publik BeresKonten. Semua endpoint /v1 selain OpenAPI wajib Authorization: Bearer <api_key> milik pengguna berbayar/trial, dengan scope read untuk GET dan write untuk perubahan. Error selalu berbentuk {error:{code,message}}. Profile adalah workspace milik pemilik API key; external_id boleh dipakai menggantikan id profile. Upload file media butuh R2 aktif; media dari URL, usage, PATCH metadata, dan bulk-delete berfungsi tanpa R2, sedangkan presigned/chunked belum aktif dan menjawab 503.',
    },
    servers: [{ url: origin }],
    tags: [...new Set(API_OPERATIONS.map((o) => o.tag))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', description: 'API key BeresKonten dari dashboard' },
      },
      schemas: {
        Error: {
          type: 'object', required: ['error'], additionalProperties: false,
          properties: {
            error: {
              type: 'object', required: ['code', 'message'], additionalProperties: false,
              properties: { code: { type: 'string' }, message: { type: 'string' } },
            },
          },
        },
        Envelope: {
          type: 'object',
          description: 'Sebagian besar respons memakai {data: ...}; daftar profile juga memuat next_cursor.',
          properties: {
            data: {},
            next_cursor: { type: ['string', 'null'] },
          },
          additionalProperties: true,
        },
        Profile: {
          type: 'object',
          required: ['id', 'name', 'external_id', 'is_default', 'created_at'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            external_id: { type: ['string', 'null'], maxLength: 128 },
            colour: { type: 'string' },
            timezone: { type: 'string' },
            is_default: { type: 'boolean' },
            account_count: { type: 'integer', minimum: 0 },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        ProfileCreate: {
          type: 'object', required: ['name'], additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 80 },
            external_id: { type: ['string', 'null'], maxLength: 128 },
            colour: { type: 'string' },
            timezone: { type: 'string', default: 'Asia/Jakarta' },
          },
        },
        ProfileUpdate: {
          type: 'object', additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 2, maxLength: 80 },
            external_id: { type: ['string', 'null'], maxLength: 128 },
            colour: { type: 'string' },
            timezone: { type: 'string' },
          },
        },
        ConnectPlatform: {
          type: 'string',
          enum: ['meta', 'facebook', 'instagram', 'threads', 'tiktok', 'youtube', 'linkedin', 'linkedin_page', 'pinterest', 'x', 'telegram', 'discord'],
        },
        ConnectLinkCreate: {
          type: 'object', required: ['platform'], additionalProperties: true,
          properties: {
            platform: { $ref: '#/components/schemas/ConnectPlatform' },
            workspace_id: { type: 'string' },
            label: { type: 'string', maxLength: 80 },
            single_use: { type: 'boolean', default: true },
            reusable: { type: 'boolean' },
            expires_minutes: { type: 'number', minimum: 5, maximum: 43200 },
            expires_hours: { type: 'number', minimum: 1, maximum: 720 },
            redirect_url: { type: 'string', format: 'uri' },
            state: { type: 'string', maxLength: 512 },
          },
        },
        ProfileConnectLinkCreate: {
          allOf:[{ if:{ required:['headless'],properties:{ headless:{const:true} } },then:{ required:['redirect_url'] } }],
          type: 'object', additionalProperties: false,
          properties: {
            platforms: { type: 'array', minItems: 1, maxItems: 6, items: { $ref: '#/components/schemas/ConnectPlatform' } },
            redirect_url: { type: 'string', format: 'uri' },
            state: { type: 'string', maxLength: 512 },
            headless: { type: 'boolean', default: false, description: 'Khusus Agency. Lewati halaman pengantar, tetap gunakan persetujuan OAuth dan redirect_url HTTPS terdaftar.' },
          },
        },
        RedirectOriginCreate: {
          type: 'object', required: ['origin'], additionalProperties: false,
          properties: { origin: { type: 'string', format: 'uri', example: 'https://app.contoh.id' } },
        },
        ConnectSettings: {
          type: 'object', additionalProperties: false,
          properties: { brand_name: { type: ['string', 'null'], maxLength: 80 } },
        },
        MediaUploadForm: {
          type: 'object', required: ['file'], additionalProperties: false,
          properties: {
            file: { type: 'string', format: 'binary' },
            workspace_id: { type: 'string', maxLength: 128 },
            alt_text: { type: 'string', maxLength: 500 },
            width: { type: 'integer', minimum: 1, maximum: 100000 },
            height: { type: 'integer', minimum: 1, maximum: 100000 },
          },
        },
        MediaFromUrlCreate: {
          type: 'object', required: ['url'], additionalProperties: false,
          properties: {
            url: { type: 'string', format: 'uri', description: 'URL HTTPS publik; byte tidak disalin' },
            workspace_id: { type: 'string', maxLength: 128 },
            filename: { type: 'string', maxLength: 255 },
            content_type: { type: 'string', maxLength: 128 },
            size_bytes: { type: 'integer', minimum: 1 },
            alt_text: { type: ['string', 'null'], maxLength: 500 },
            width: { type: 'integer', minimum: 1, maximum: 100000 },
            height: { type: 'integer', minimum: 1, maximum: 100000 },
          },
        },
        MediaUpdate: {
          type: 'object', additionalProperties: false, minProperties: 1,
          properties: {
            alt_text: { type: ['string', 'null'], maxLength: 500 },
            filename: { type: 'string', minLength: 1, maxLength: 255 },
            width: { type: ['integer', 'null'], minimum: 1, maximum: 100000 },
            height: { type: ['integer', 'null'], minimum: 1, maximum: 100000 },
          },
        },
        MediaBulkDelete: {
          type: 'object', required: ['ids'], additionalProperties: false,
          properties: {
            ids: {
              type: 'array', minItems: 1, maxItems: 100,
              items: { type: 'string', minLength: 1, maxLength: 128 },
            },
          },
        },
        MediaUploadSessionCreate: {
          type: 'object', additionalProperties: false,
          description: 'Kontrak sesi presigned/chunked; belum aktif dan menjawab 503 tanpa membuat sesi.',
          properties: {
            filename: { type: 'string', maxLength: 255 },
            content_type: { type: 'string', maxLength: 128 },
            size_bytes: { type: 'integer', minimum: 1 },
            workspace_id: { type: 'string', maxLength: 128 },
            alt_text: { type: ['string', 'null'], maxLength: 500 },
          },
        },
        MediaUploadComplete: {
          type: 'object', additionalProperties: false,
          description: 'Kontrak penyelesaian chunked; belum aktif dan menjawab 503.',
          properties: {
            parts: {
              type: 'array', maxItems: 10000,
              items: {
                type: 'object', required: ['part'], additionalProperties: true,
                properties: {
                  part: { type: 'integer', minimum: 1, maximum: 10000 },
                  etag: { type: 'string', maxLength: 256 },
                },
              },
            },
          },
        },
      },
    },
  };
}

function describeWebhook(op,entry) {
  const name = op.operationId;
  const create = name==='createWebhook', update = name==='updateWebhook';
  const deliveries = name==='listWebhookDeliveries';
  const text = { type:'string' };
  const config = {
    profile_id:{ type:['string','null'] },active:{ type:'boolean' },
    events:{ type:'array',uniqueItems:true,items:{ type:'string',enum:Object.keys(hookEvents) } },
  };
  const endpoint = { type:'object',properties:{ ...config,id:text,host:text,revision:text,created_at:text,has_secret:{ type:'boolean' } } };
  const delivery = { type:'object',properties:{
    id:text,event_id:text,event:text,status:text,created_at:text,next_attempt_at:{ type:['string','null'] },
    attempts:{ type:'array',items:{ type:'object',properties:{ attempt:{type:'integer'},started_at:text,finished_at:text,
      outcome:text,http_status:{type:['integer','null']} } } },
  } };
  entry['x-api-key-scope'] = op.method==='get' ? 'read' : 'write';
  entry.responses[503]=errorResponse('Penyimpanan atau enkripsi belum siap');
  const result = entry.responses[op.status || 200].content['application/json'];
  if (create || name==='testWebhook') entry.parameters.push({
    name:'Idempotency-Key',in:'header',required:!create,schema:{ type:'string',pattern:'^[A-Za-z0-9_-]{1,128}$' },
  });
  if (deliveries || name==='listWebhooks') {
    entry.parameters.push({name:'limit',in:'query',schema:{ type:'integer',minimum:1,maximum:deliveries?50:100 }},
      {name:'cursor',in:'query',schema:text});
    if (!deliveries) entry.parameters.push({name:'profile_id',in:'query',schema:text});
    result.schema={type:'object',properties:{data:{type:'array',items:deliveries ? delivery : endpoint},next_cursor:{type:['string','null']}}};
  } else if (create || update) {
    entry.requestBody = { required:true,content:{ 'application/json':{schema:{
      type:'object',additionalProperties:false,minProperties:1,required:create?['url']:[],
      properties:{ ...config,url:{type:'string',format:'uri',maxLength:2048},...(!create && {revision:text}) },
    }} } };
    result.schema={type:'object',properties:{ ...endpoint.properties,
      secret:{ type:'string',readOnly:true,description:'Hanya saat menerbitkan kunci baru. Simpan di server penerima.' } }};
    if (create) entry.responses[200]={description:'Permintaan sebelumnya, tanpa secret'};
  } else if (op.method==='post') {
    delete entry.requestBody;
    result.schema=delivery;
  } else if (op.method==='get') result.schema=endpoint;
}
