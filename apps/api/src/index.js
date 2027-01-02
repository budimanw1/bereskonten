import { beginSellerState, consumeSellerState, resourceAllowed, tenantConflict } from './tenant-access.js';
import { metaPrivacy, providerId } from './meta-privacy.js';
import { dashboardSeller } from './dashboard-seller.js';
import { dashboardAssets } from './dashboard-assets.js';
import { mediaPanel } from '../../web/src/asset-panels.js';
import { analyticsRequest, matchAnalytics } from './analytics.js';
import { analyticsOperations, analyticsRoute, analyticsTools } from './analytics-contract.js';
import { analyticsProviders } from './analytics-platforms.js';
import { guardPublishing, grantList, reconnectMessage, expiryMs } from './platform-permissions.js';
import { reconcile, parentStatus, quarantine, holdRequestAllowed, validHold, deliveryLimit } from './incident-recovery.js';
import { dueTasks, cronProbe } from './heartbeat.js';
import { monitorTask, evaluateOperations } from './operations.js';
import { merchantConfig, merchantQr } from './merchant-qr.js';
import { referralPage } from './referral-ledger.js';
import { dispatchHooks } from './hook-dispatch.js';
import { safeKeyName } from '../../../packages/shared/src/key-metadata.js';
import { dashboardHooks } from './dashboard-webhooks.js';
import { privateByDefault } from '../../../packages/shared/src/response-policy.js';
import { webhookApi } from './public-webhooks.js';
import { legacyDocument, inviteDocument, demoProfile, demoVideos, demoForm, demoStatus } from '../../web/src/legacy-views.js';
import { escapeUI as escapeDemoText } from '../../../packages/ui/src/ui-system.js';
// BeresKonten API — entry Cloudflare Worker (apps/api) + D1 + Cron Trigger.
// Cutover monorepo: entry fisik di apps/api/src/index.js; worker/wrangler.toml menunjuk ke sini.
import { metaCallbackPage } from '../../web/src/meta-callback.js';
import { brandAssetResponse } from './brand-assets.js';
import { GAMIS_JPG_BASE64 } from './gamis-image.js';
import { handleGoogleAuth, currentUser, destroySession } from './google-auth.js';
import { dashboardHomeHtml } from '../../web/src/dashboard-home.js';
import { dashboardPage, pages as dashboardPages } from '../../web/src/dashboard-pages.js';
import { handleEmailAuth, handleOnboarding } from './email-auth.js';
import { A11Y_CSS } from '../../../packages/ui/src/a11y-css.js';
import { shellPage } from '../../../packages/ui/src/shell.js';
import { guide } from '../../web/src/docs-content.js';
import { docsView } from '../../web/src/public-views.js';
import {
  settingsView, keyListView, newKeyView, billingView, affiliateView,
  accountsView, workspacesView, membersView, integrationsView, mcpView,
} from '../../web/src/account-views.js';
import { termsPage, privacyPage } from '../../web/src/legal-pages.js';
import { ensureWorkspaceSchema, listWorkspaces, createWorkspace, WORKSPACE_COLOURS, listProfiles, createProfile, getProfileWorkspace, updateProfileWorkspace, deleteProfileWorkspace } from './workspaces.js';
import { ensureMemberSchema, listMembers, inviteMember, revokeInvite, removeMember, acceptInvite, accessibleWorkspaces } from './workspace-members.js';
import { listIdeas, getIdea, createIdea, updateIdea, deleteIdea, moveIdea, listIdeaColumns, createIdeaColumn, updateIdeaColumn, deleteIdeaColumn, ideaToPost } from './ideas.js';
import { calendarPosts, importPostsCsv, ensurePostSchema } from './calendar.js';
import { listLinks, getLink, createLink, updateLink, deleteLink, linkStats, handleShortLink } from './links.js';
import { listAutomations, getAutomation, createAutomation, updateAutomation, deleteAutomation, processComment, recordInboxEvent, verifyMetaSignature, listAutomationRuns, testAutomation, ensureAutomationSchema, automationAccountDisabled } from './automations.js';
import { listAccounts, getAccount, disconnectAccount, assertAccountLimit, withAccountQuotaLock, ensureAccountSchema, canAccessDestination, legacyOwnerId, planForUser, accountMovePreview, moveAccount, activateAccount, isAccountPlanSuspended } from './accounts.js';
import { ensureBackendHardeningSchema, checkApiKeyRecord, touchApiKeyLastUsed, validateScopes, serializeScopes, effectiveScopes, revokeApiKey, recordError, listErrorLogs, claimIdempotency, completeIdempotency, releaseIdempotency, pruneExpiredIdempotency, effectivePlan, assertQuota, reservePostQuota, releasePostQuota, quotaBackoff } from '../../../packages/shared/src/backend-hardening.js';
import { listMedia, getMedia, deleteMedia, updateMedia, bulkDeleteMedia, mediaUsage, assertChunkedUploadAvailable, registerMediaFromUrl, uploadMedia, serveMedia, mediaStorageStatus, sweepExpiredMediaStaging } from './media-storage.js';
import { emailProviderStatus } from './email-provider.js';
import { hasTokenEncryptionKey, tokenEncryptionKeyValid } from '../../../packages/shared/src/security.js';
import { enforceRateLimit, encryptTokenValue, decryptToken, isEncryptedToken, verifyCsrf } from '../../../packages/shared/src/security.js';
import { handleAccountSecurity } from './account-security.js';
import { handleQrisListenerWebhook, handleQrisBillingRequest, isQrisBillingPath, qrisListenerConfigured } from './qris-payments.js';
import { withObservability, observabilityReadiness, errorSummary, pruneErrorLogs, normalizeRoute } from './observability.js';
import { handleBillingVoucherRequest, isBillingVoucherPath, createVoucher, listVouchers, deactivateVoucher, expireBillingInvoices } from './billing-vouchers.js';
import { handleAdmin, handleAdminRequest, requireSuperAdmin, ensureAdminSchema, isUserDisabled, postOwnerDisabled, isSuperAdmin } from './admin.js';
import { getProfile, updateProfile, listPostingTimes, replacePostingTimes, addPostingTime, deletePostingTime, updateWorkspaceTimezone, nextQueueSlot, changePassword } from './profile-prefs.js';
import { linkedinConfigured, linkedinScopes, linkedinAuthUrl, linkedinExchangeCode, linkedinProfile, linkedinToken, syncLinkedinDestinations, linkedinPost, linkedinPosts, linkedinPostById, linkedinInsights, linkedinPublishingLimit, linkedinAudience, linkedinOrganizationComments, linkedinOrganizationComment, LINKEDIN_TEXT_LIMIT } from './linkedin.js';
import { buildPinterestAffiliatePin, ensurePinterestPostColumns, validateHttpsUrl, validateShopeeAffiliateUrl, addAffiliateDisclosure, assertNoFalseClaims } from './pinterest-affiliate.js';
import { pinterestConfigured, pinterestScopes, pinterestAuthUrl, pinterestExchangeCode, pinterestProfile, pinterestBoards, pinterestCreateBoard, normalizePinterestBoard, pinterestToken, syncPinterestDestinations, pinterestPost, pinterestPins, pinterestPinById, pinterestInsights, pinterestPublishingLimit, pinterestAudience, isShopeeLink } from './pinterest.js';
import { normalizePlatformPost, mergePlatformPosts, platformBestTimes } from './platform-history.js';
import { xConfigured, xPkcePair, xAuthUrl, xExchangeCode, xProfile, xToken, syncXDestination, xPost, xReply, xPosts, xMentions, xInsights, xQuota, xCostEstimate } from './x.js';
import { telegramStatus, connectTelegramBot, telegramPost, telegramReply, telegramChatStatus, telegramHistory, telegramInsights } from './telegram.js';
import { discordConfigured, discordAuthUrl, discordExchangeCode, discordUserProfile, discordUserGuilds, discordBotGuilds, syncDiscordDestinations, discordPost, discordReply, discordMessages, discordInsights, discordUserToken } from './discord.js';
import {
  listAffiliateProducts, createAffiliateProduct, getAffiliateProduct,
  updateAffiliateProduct, deleteAffiliateProduct, affiliateProductStats,
  affiliateProductToPost, setShopeeCredentials, shopeeCredentialsStatus,
  deleteShopeeCredentials, shopeeProductOffers, shopeeGenerateShortLink,
  importShopeeOffer, shopeeConversionReport,
} from './shopee-affiliate.js';
import { corsPreflight, withSecurityHeaders, trustedOrigin, enforceRequestBodyLimit, fetchPublicHttps, validatePublicHttpsUrl } from './http-security.js';
import { permissionForRoute, RESOURCE_TABLES } from './route-permissions.js';
import { canWorkspaceRole } from '../../../packages/shared/src/backend-hardening.js';
import { agencyLinks, failedAgencyRedirect, CONNECT_PLATFORMS, createConnectLink, listConnectLinks, revokeConnectLink, resolveConnectToken, startConnectAttempt, connectContext, claimConnectAttempt, completeConnectAttempt, failConnectAttempt, connectPage, CONNECT_COOKIE_CLEAR, ensureConnectLinkSchema, listRedirectOrigins, createRedirectOrigin, deleteRedirectOrigin, getConnectSettings, updateConnectSettings, connectRedirectUrl, normalizeConnectPlatform } from './connect-links.js';
import { buildOpenApi } from './openapi.js';
import { tiktokCreatorInfo, tiktokPublishingLimit, tiktokMusicCapability, tiktokVideos, tiktokVideo, tiktokPublishStatus, tiktokAudience, tiktokCommentsUnavailable, uploadTikTokVideoFile } from './tiktok.js';
import { normalizeTikTokPlatformPost, tikTokBestTimes, tikTokCreatorLookupUnavailable, ensureTikTokInsightSchema, saveTikTokInsightSnapshot, tikTokInsightHistory, rotateTikTokInsightSnapshots } from './tiktok-superior.js';
import { TIKTOK_BUSINESS_SCOPES, tiktokBusinessConfig, tiktokBusinessStatus, getTikTokBusinessConnection, exchangeTikTokBusinessCode, saveTikTokBusinessConnection, listTikTokBusinessComments, mutateTikTokBusinessComment, tiktokBusinessAccountInsights, tiktokBusinessVideoInsights, tiktokBusinessDemographics, subscribeTikTokBusinessWebhook, verifyTikTokBusinessWebhook, processTikTokBusinessWebhook, disconnectTikTokBusiness, normalizeTikTokBusinessComments } from './tiktok-business.js';
import { shopeeSellerConfig, shopeeSellerStatus, shopeeSellerChatStatus, shopeeAuthUrl, exchangeShopeeSellerCode, saveShopeeSellerShop, listShopeeSellerShops, getShopeeSellerShop, refreshShopeeSellerToken, callShopeeSeller, disconnectShopeeSellerShop, listShopeeSellerChatConversations, listShopeeSellerChatMessages, sendShopeeSellerChatMessage, createShopeeSellerChatDraft, listShopeeSellerChatDrafts, decideShopeeSellerChatDraft, verifyShopeeSellerWebhook, processShopeeSellerWebhook, SHOPEE_SELLER_OPERATIONS } from './shopee-seller.js';
import { normalizeMediaItems, normalizeTargetMedia, normalizeThreadParts, normalizeTargetOptions, validatePostContentForDestinations, storedPostContent, effectivePostContent } from './post-content.js';
import { normalizePostInput, mapPostStatusFilter, scheduledPostCounts, cancelScheduledForAccount, REMOVABLE_POST_STATUSES } from './posts-api.js';
import { WAVE_PLATFORMS, instagramPlan, facebookPlan, threadsPlan, normalizeWavePost, mergeWavePosts, bestTimesFromPosts, youtubeQuotaInfo, publishingLimitShape, dmMessagePayload, dmReactionPayload } from './meta-youtube-wave.js';
import { parseLimit, decodeCursor, encodeCursor } from './api-contract.js';
import {
  ensureEngagementSchema, upsertComments, upsertConversations, listComments,
  commentCounts, getComment, updateComment, resolveComments, resolveAllComments,
  replyToComment, moderateComment, syncEngagement, lastEngagementSync,
  listConversations, getConversation, updateConversation, resolveConversations,
  listMessages, sendDm, retryDm, getDmAttachment, getDmMessage, setDmReaction, listSavedReplies,
  createSavedReply, updateSavedReply, deleteSavedReply, getQueuedReply, getInstagramContact, getDmContact,
} from './engagement.js';
const PLATFORMS = ['telegram', 'instagram', 'tiktok', 'threads', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin', 'discord'];
const MAX_RETRIES = deliveryLimit;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
const ENDPOINTS = [
  ...analyticsOperations.map(op => op.method.toUpperCase() + ' ' + op.path),
  'GET /v1/webhooks/{id}', 'PATCH /v1/webhooks/{id}', 'GET /v1/webhooks/{id}/deliveries',
  'POST /v1/webhooks/{id}/deliveries/{deliveryId}/resend', 'POST /v1/webhooks/{id}/test',
  'GET /v1/referrals/events', 'GET /v1/webhooks', 'POST /v1/webhooks', 'DELETE /v1/webhooks/{id}',
  'GET /health', 'GET /health/ready', 'GET /v1/api-keys', 'POST /v1/api-keys', 'DELETE /v1/api-keys/{id}', 'GET /v1/errors', 'GET /v1/errors/summary', 'GET /v1/admin/summary', 'GET /v1/admin/users', 'GET /v1/admin/users/{id}', 'POST /v1/admin/users/{id}/extend-trial', 'PATCH /v1/admin/users/{id}/plan', 'POST /v1/admin/users/{id}/disable', 'POST /v1/admin/users/{id}/enable', 'PATCH /v1/admin/users/{id}/status', 'GET /v1/admin/audit-logs', 'GET /v1/media', 'POST /v1/media', 'POST /v1/media/upload', 'POST /v1/media/from-url', 'GET /v1/media/usage', 'POST /v1/media/bulk-delete', 'POST /v1/media/uploads', 'PUT /v1/media/{id}/parts/{part}', 'POST /v1/media/{id}/complete', 'GET /v1/media/{id}', 'PATCH /v1/media/{id}', 'DELETE /v1/media/{id}', 'GET /v1/openapi.json', 'GET /v1/me', 'GET /v1/accounts',
  'GET /v1/destinations', 'POST /v1/destinations', 'GET /v1/destinations/{id}', 'DELETE /v1/destinations/{id}', 'POST /v1/destinations/{id}/test',
  'GET /v1/posts', 'POST /v1/posts', 'GET /v1/posts/counts', 'POST /v1/posts/cancel-scheduled', 'GET /v1/posts/{id}', 'PATCH /v1/posts/{id}', 'DELETE /v1/posts/{id}',
  'POST /v1/posts/{id}/schedule', 'POST /v1/posts/{id}/publish-now', 'POST /v1/posts/{id}/cancel', 'POST /v1/posts/{id}/retry', 'POST /v1/posts/{id}/remove',
  'GET /v1/deliveries', 'POST /v1/deliveries/{id}/retry', 'POST /v1/deliveries/{id}/mark-done',
  'POST /v1/billing/qris-invoices', 'GET /v1/billing/qris-invoices', 'GET /v1/billing/qris-invoices/{id}', 'POST /webhooks/qris-listener', 'POST /v1/billing/vouchers/validate', 'POST /v1/billing/invoices', 'GET /v1/billing/invoices', 'GET /v1/billing/invoices/{id}', 'POST /v1/billing/invoices/{id}/cancel', 'GET /v1/billing/vouchers', 'POST /v1/billing/vouchers', 'DELETE /v1/billing/vouchers/{code}',
  'POST /v1/pinterest/affiliate-pins', 'GET /v1/shopee/products', 'POST /v1/shopee/products', 'GET /v1/shopee/products/{id}', 'PATCH /v1/shopee/products/{id}', 'DELETE /v1/shopee/products/{id}', 'GET /v1/shopee/products/{id}/stats', 'POST /v1/shopee/products/{id}/to-post', 'POST /v1/shopee/products/import-offer', 'GET /v1/shopee/credentials', 'PUT /v1/shopee/credentials', 'DELETE /v1/shopee/credentials', 'GET /v1/shopee/product-offers', 'POST /v1/shopee/generate-short-link', 'GET /v1/shopee/conversion-report', 'GET /v1/workspaces', 'POST /v1/workspaces', 'GET /v1/workspaces/{id}/members', 'POST /v1/workspaces/{id}/invites', 'GET /v1/connect-links', 'POST /v1/connect-links', 'DELETE /v1/connect-links/{id}', 'GET /v1/ideas', 'POST /v1/ideas', 'PATCH /v1/ideas/{id}', 'DELETE /v1/ideas/{id}', 'POST /v1/ideas/{id}/move', 'POST /v1/ideas/{id}/to-post', 'GET /v1/idea-columns', 'POST /v1/idea-columns', 'PATCH /v1/idea-columns/{id}', 'DELETE /v1/idea-columns/{id}', 'GET /v1/calendar', 'POST /v1/posts/import-csv', 'GET /v1/links', 'POST /v1/links', 'PATCH /v1/links/{id}', 'DELETE /v1/links/{id}', 'GET /v1/links/{id}/stats', 'GET /l/{slug}',
];


const DASHBOARD_HTML = "<!doctype html>\n<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Dasbor \u00b7 BeresKonten</title>\n<style>\n:root{--n:#1C2C50;--p:#EC4380;--rose:#bc215b;--ink:#586680;--line:#e1e6ef;--bg:#f5f7fb;--soft:#fff0f6;--gap:clamp(14px,1.55vw,24px)}\n*{box-sizing:border-box;min-width:0}\nbody{margin:0;background:var(--bg);color:var(--n);font:14px/1.5 system-ui,sans-serif}\nh1,h2,p,fieldset,figure,dl,dd{margin:0}\nh1{font-size:clamp(25px,3vw,32px);letter-spacing:-1px}\nh2{font-size:18px;letter-spacing:-.45px}\np,small,.muted,dt{color:var(--ink)}\nsmall,dt{font-size:12px}\na{color:var(--rose);text-underline-offset:3px}\nsvg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;vertical-align:middle}\n[hidden]{display:none!important}\n:focus-visible,label:has(>.sr:focus-visible){outline:3px solid #2563eb;outline-offset:3px}\n.sr,.skip:not(:focus){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}\n.skip:focus{position:fixed;top:4px;left:4px;background:white;z-index:9;padding:12px}\nbutton,.btn,input,textarea,select{font:inherit;color:inherit;border:1px solid #ced6e3;border-radius:10px;background:white;padding:10px 12px}\ninput:not([type=checkbox]),textarea,select{width:100%}\ntextarea{resize:vertical;display:block}\ninput{accent-color:var(--rose)}\nbutton,.btn,.row,.brand,nav a,.choice,.stat,.platform{display:flex;align-items:center;gap:9px}\nbutton,.btn,.choice{justify-content:center;font-weight:650;text-decoration:none;cursor:pointer;min-height:42px}\nbutton:hover,.btn:hover,.choice:hover,nav a:hover{background:var(--bg)}\n.primary{background:#ca2866;color:white;border-color:transparent}\n.primary:hover{background:#ab184f}\n.icon{border:0;background:transparent;color:var(--ink);padding:8px;min-width:38px;text-decoration:none}\n.icon:hover,.link:hover{color:var(--rose);background:var(--soft)}\n.link{background:none;border:0;padding:0;color:var(--rose);min-height:30px;font-size:13px;text-decoration:underline}\n.row{justify-content:space-between;flex-wrap:wrap}\n.stack,.grid,.panels,.stats,.choices{display:grid;gap:var(--gap)}\n.stack{gap:14px}\n.grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))}\n.card,dialog{background:white;border:1px solid var(--line);border-radius:18px;padding:var(--gap);box-shadow:0 3px 8px #1c2c5004}\nheader{background:white;border-bottom:1px solid var(--line);padding:12px 16px}\n.brand{font-size:21px;letter-spacing:-1px;font-weight:800;text-decoration:none;color:var(--n);margin-right:auto}\n.brand svg{width:34px;height:36px}\nnav{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:16px}\nnav a{color:var(--ink);font-weight:600;padding:10px 8px;text-decoration:none;border-radius:10px;gap:8px}\nnav small,.owner,#menu[aria-expanded=false]+nav,main>.view:not(:target),main:has(>.view:target)>.home{display:none}\nbody:not(:has(main :target)) .homeLink,body:has(#dasbor:target) .homeLink,nav a.active{background:var(--soft);color:var(--rose)}\nmain{max-width:1460px;margin:auto;padding:20px 14px 56px}\nmain>section{display:grid;gap:var(--gap)}\n#pesan:not(:empty){padding:12px;background:#eaf0fc;color:#354e76;font-size:13px;border-radius:10px;margin-bottom:15px}\n.date{font-size:13px}\n.stats,.choices,.numbers{grid-template-columns:repeat(2,minmax(0,1fr))}\n.stats{gap:10px}\n.stat{position:relative;padding:14px;gap:10px;overflow:hidden}\n.stat i,.avatar,.app{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:12px;background:var(--tint);color:var(--color)}\n.stat strong{display:block;font-size:25px;line-height:1.2}\n.stat p{font-size:13px;font-weight:550}\n.blue{--color:#345dcc;--tint:#eaf1ff}\n.green{--color:#09785f;--tint:#def7ee}\n.gold{--color:#985609;--tint:#fff2d8}\n.red{--color:#bd364d;--tint:#ffe8ee}\n.badge{display:inline-flex;align-items:center;gap:6px;border-radius:20px;background:var(--tint);color:var(--color);padding:5px 10px;font-size:12px;font-weight:650;white-space:nowrap}\n.badge:before{content:\"\";background:currentColor;border-radius:50%;width:6px;height:6px}\n.profile{background:radial-gradient(circle at 103% -25%,#ec43804d,transparent 48%),repeating-radial-gradient(circle at 102% -20%,transparent 0 15px,#ffffff12 16px,transparent 17px 26px),var(--n);color:white;overflow-wrap:anywhere;padding:22px}\n.reconnect{display:inline-block;margin-top:14px;color:white;font-size:12px}\n.profile small,.profile dt{color:#d9e2f7}\n.profile .platform{font-size:20px;gap:13px}\n.app{width:46px;height:46px;background:#10131f;color:white}\n.app svg{width:28px;height:28px}\n.numbers{display:grid;gap:14px;border-top:1px solid #ffffff32;padding-top:16px;margin-top:18px}\ndd{font-size:19px;font-weight:700}\n.platform{font-weight:600;gap:12px}\n.platform>svg{width:24px;height:24px}\n.connect{display:grid;gap:12px}\n.connect .row{border-top:1px solid var(--line);padding-top:12px}\n.connect a{font-size:12px;font-weight:650}\n.connect .icon{display:inline-grid;vertical-align:middle;place-items:center;margin-left:4px}\n.connect .icon svg{width:16px;height:16px}\n.queue{padding:0;overflow:hidden}\n.queue>.row{padding:var(--gap)}\n#filter{width:auto;font-size:13px}\ntable{border-collapse:collapse;width:100%;text-align:left}\ntd,th{padding:14px 10px;border-top:1px solid var(--line)}\nth{font-size:12px;background:#f8f9fc;color:var(--ink);font-weight:600}\ntd{font-size:13px;overflow-wrap:anywhere}\ntd:first-child,th:first-child{padding-left:var(--gap)}\ntd b,.profile small,.preview small{display:block}\ntd a{font-weight:600;color:var(--n);text-decoration-style:dotted}\ntd .icon{min-height:38px}\ntd .icon svg{width:17px}\ntd small{display:block;margin-top:3px}\n#empty{padding:22px;text-align:center}\ndialog{color:inherit;width:min(960px,96%);max-height:94dvh;padding:clamp(16px,2.4vw,32px)}\ndialog::backdrop{background:#101b39a3}\nbody:has(dialog:modal){overflow:hidden}\ndialog[open]:not(:modal){position:relative;max-height:none;margin:0;width:100%}\ndialog[open]:not(:modal):not(:target){display:none}\nfieldset,legend{padding:0;border:0}\nlegend,label{font-weight:600;font-size:13px}\nlegend,label:not(.choice){display:block;margin-bottom:6px}\n.choices{gap:8px}\n.choice{border:1px solid #d6ddeb;padding:9px;border-radius:10px;justify-content:start;overflow-wrap:anywhere}\n.choice:has(:checked),button[aria-pressed=true]{background:var(--soft);border-color:var(--p);color:var(--rose)}\n.choice input{margin:0;width:16px;height:16px;flex:none}\n.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}\n.tabs .choice{min-height:34px;padding:6px 10px;border-radius:8px}\n.composer{display:grid;gap:16px}\n.preview{overflow-wrap:anywhere;background:var(--bg);border-radius:14px;padding:18px;align-self:start}\n.preview figure{overflow:hidden;margin-top:14px;padding:14px}\n.photo{aspect-ratio:4/3;display:grid;place-items:center;border-radius:10px;background:#eef1f7;color:var(--ink);margin:12px 0}\n.photo img{max-height:250px;width:100%;height:100%;object-fit:contain;min-height:0}\n.photo svg{width:40px;height:40px;stroke-width:1.3}\n#copy{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--n)}\n#error:empty{display:none}\n#error{color:#a72243}\n.actions{display:flex;flex-wrap:wrap;gap:8px;border-top:1px solid var(--line);padding-top:15px}\n.actions button{flex:auto}\n#cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}\n#cal>*{background:white;padding:4px;font-size:12px}\n#cal>b{text-align:center;background:var(--bg);padding:9px 0}\n.day{min-height:72px}\n.day.out{background:#f7f9fc!important;color:var(--ink)}\n.day time{display:inline-grid;place-items:center;border-radius:50%;width:25px;height:25px}\n.day [aria-current]{background:var(--n);color:white}\n#cal .drop{box-shadow:inset 0 0 0 2px var(--p);background:var(--soft)}\n.event{display:block;width:100%;font-size:clamp(9px,2.8vw,11px);min-height:34px;text-align:left;padding:4px 1px;color:#274ca2;background:#eaf1ff;border:0;margin-top:4px;cursor:grab;overflow-wrap:anywhere}\n.event span{display:none}\n#ubah{align-items:end}\n.board article{background:#f9fafd;border-radius:12px;padding:14px;overflow-wrap:anywhere}\n.board article+article{margin-top:10px}\n.media svg{display:block;width:60px;height:60px;margin:22px auto;stroke-width:1}\n@media(max-width:719px){\nbody:has(#menu:not([hidden])) header{position:sticky;top:0;z-index:2;max-height:90dvh;overflow:auto}\n#menu{order:2}\n#menu+nav{order:3;width:100%}\n#buatLink{font-size:13px;padding:8px}\ninput:not([type=checkbox]),select,textarea{font-size:16px}\nthead{position:absolute;clip-path:inset(50%)}\ntable,tbody{display:block}\ntr{display:grid;grid-template-columns:1fr auto auto;gap:7px;border-top:1px solid var(--line);padding:14px;align-items:center}\ntd,td:first-child{border:none;padding:0}\ntd:first-child{grid-column:1/-1}\ntd:nth-child(2) small{display:inline;margin-left:6px}\ntd:nth-child(2) small:after{content:\" WIB\"}\ntd .link{margin-left:auto}\n:target{scroll-margin-top:80px}\n}\n@media(max-width:370px){.brand{font-size:17px;gap:4px}.brand svg{width:26px}.stat{padding:10px;gap:6px}.stat i{width:28px}.choice{padding:6px;gap:5px}.choices{grid-template-columns:1fr}header{padding:8px}nav a{font-size:12px}}\n@media(min-width:720px){\nheader{position:fixed;inset:0 auto 0 0;width:210px;overflow:auto;display:flex;flex-direction:column;padding:28px 16px 18px;border-right:1px solid var(--line)}\nheader.row{justify-content:start;align-items:stretch;gap:22px;flex-wrap:nowrap}\n.brand{margin-left:7px}\n#menu{display:none}\nnav,#menu[aria-expanded=false]+nav{display:grid;grid-template-columns:1fr;margin:0}\nnav small{display:block;text-transform:uppercase;letter-spacing:1.4px;font-weight:650;font-size:10px;padding:12px 12px 6px}\nnav a{padding:11px 12px;gap:12px}\n.owner{display:flex;margin-top:auto;padding:18px 0 0;border-top:1px solid var(--line)}\n.avatar{background:var(--soft);color:var(--rose);border-radius:50%}\nmain{margin-left:210px;padding:30px clamp(20px,3vw,50px) 60px}\naside{grid-template-columns:1fr 1fr;align-self:start}\n.choices{grid-template-columns:repeat(4,1fr)}\n.composer{grid-template-columns:1.45fr 1fr;gap:20px}\n.day{min-height:102px}\n#cal>*{padding:7px}\n.event{padding:5px}\n.event span{display:block}\n}\n@media(min-width:960px){\n.stats{grid-template-columns:repeat(4,1fr);gap:var(--gap)}\n.stat{padding:18px;gap:14px}\n.stat i{width:44px;height:44px}\n.stat svg{width:23px;height:23px}\n.stat strong{font-size:28px}\n#ubah{grid-template-columns:1.2fr 1fr auto}\n}\n@media(min-width:1120px){\n.panels{grid-template-columns:minmax(0,1fr) clamp(304px,25vw,372px)}\naside{grid-template-columns:1fr}\ntd:first-child{width:48%}\ntd:last-child{width:56px}\n}\n@media(min-width:1650px){main{margin-inline:auto;width:calc(100% - 210px);position:relative;left:105px}}\n@media(prefers-reduced-motion:no-preference){button,a,.choice{transition:background-color .15s}}\n${A11Y_CSS}</style>\n</head>\n<body>\n<svg style=\"position:absolute;width:0;height:0\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\">\n<defs>\n<linearGradient id=\"ig\" x1=\"0\" y1=\"1\" x2=\".8\" y2=\"0\"><stop stop-color=\"#ffad22\"/><stop offset=\".5\" stop-color=\"#e42a69\"/><stop offset=\"1\" stop-color=\"#832ad6\"/></linearGradient>\n<g id=\"tt\" stroke=\"none\" fill=\"currentColor\"><path id=\"note\" d=\"M14 3h3q.6 4 5 4.6v3.6q-3-.1-5-1.7V16a6.7 6.7 0 1 1-6-6.6v3.9A3 3 0 1 0 13.2 16V3Z\"/><use href=\"#note\" x=\"-1\" y=\"-.8\" fill=\"#00c5cb\"/><use href=\"#note\" x=\".8\" y=\".6\" fill=\"#f13060\"/><use href=\"#note\"/></g>\n<g id=\"insta\" stroke=\"white\"><rect x=\"1\" y=\"1\" width=\"22\" height=\"22\" rx=\"6\" fill=\"url(#ig)\" stroke=\"none\"/><rect x=\"5.2\" y=\"5.2\" width=\"13.6\" height=\"13.6\" rx=\"4\"/><circle cx=\"12\" cy=\"12\" r=\"3.2\"/><path d=\"M16.5 7.7h.1\"/></g>\n<path id=\"threads\" stroke=\"#171b25\" stroke-width=\"2.2\" d=\"M20 8C18 0 3-1 3 12s17 12 17 4c0-6-12-7-12-2 0 4 8 5 8-2 0-5-4-7-7-4\"/>\n<g id=\"fb\" stroke=\"none\"><circle cx=\"12\" cy=\"12\" r=\"11\" fill=\"#1865ee\"/><path fill=\"white\" d=\"M10 23v-9H7v-4h3V8q0-6 7-5v4q-3-.4-3 1v2h3l-.6 4H14v9Z\"/></g>\n<g id=\"dash\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/></g>\n<g id=\"date\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"3\"/><path d=\"M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2\"/></g>\n<path id=\"list\" d=\"M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2\"/>\n<path id=\"idea\" d=\"M9 17C9 14 5 13 5 9A7 7 0 1 1 19 9C19 13 15 14 15 17ZM10 21h4\"/>\n<g id=\"pic\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><circle cx=\"8\" cy=\"8\" r=\"2\"/><path d=\"m4 19 6-6 3 3 3-4 5 5\"/></g>\n<path id=\"chain\" d=\"m9 15 6-6m-5-2 3-3a5 5 0 0 1 7 7l-3 3m-3 3-3 3a5 5 0 0 1-7-7l3-3\"/>\n<path id=\"chat\" d=\"M21 11a9 9 0 0 1-13 8l-5 2 1-6A9 9 0 1 1 21 11ZM8 10h8m-8 4h4\"/>\n<path id=\"chart\" d=\"M4 20V10m8 10V4m8 16v-7\" stroke-width=\"3\"/>\n<path id=\"edit\" d=\"m4 16 13-13 4 4-13 13-5 1ZM14 6l4 4\"/>\n<g id=\"ok\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 3 3 5-6\"/></g>\n<g id=\"warn\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v6m0 4h.1\"/></g>\n<path id=\"bin\" d=\"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7\"/>\n<path id=\"sync\" d=\"M21 4v6h-6M3 20v-6h6M4 9a9 9 0 0 1 17 1M3 14a9 9 0 0 0 17 1\"/>\n</defs>\n</svg>\n<a class=\"skip\" href=\"#utama\">Lewati navigasi</a>\n<header class=\"row\">\n<a class=\"brand\" href=\"#dasbor\"><svg viewBox=\"0 0 36 36\" stroke=\"none\" aria-hidden=\"true\"><path fill=\"#1C2C50\" d=\"M3 2h17c11 0 13 11 7 15 10 5 6 17-5 17H3Z\"/><path fill=\"#EC4380\" d=\"M12 9q0-2 2-1l14 9q2 1 0 2l-14 9q-2 1-2-1Z\"/></svg>BeresKonten</a>\n<a class=\"btn primary\" id=\"buatLink\" href=\"#buat\"><svg viewBox=\"0 0 24 24\"><path d=\"M12 5v14M5 12h14\"/></svg>Buat post</a>\n<button id=\"menu\" class=\"icon\" hidden aria-label=\"Menu navigasi\" aria-controls=\"nav\" aria-expanded=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M3 5h18M3 12h18M3 19h18\"/></svg></button>\n<nav id=\"nav\" aria-label=\"Utama\">\n<small>Ruang kerja</small>\n<a class=\"homeLink\" href=\"#dasbor\"><svg viewBox=\"0 0 24 24\"><use href=\"#dash\"/></svg>Dasbor</a>\n<a href=\"#antrean\"><svg viewBox=\"0 0 24 24\"><use href=\"#list\"/></svg>Antrean</a>\n<a href=\"#kalender\"><svg viewBox=\"0 0 24 24\"><use href=\"#date\"/></svg>Kalender</a>\n<a href=\"#ide\"><svg viewBox=\"0 0 24 24\"><use href=\"#idea\"/></svg>Papan ide</a>\n<a href=\"#media\"><svg viewBox=\"0 0 24 24\"><use href=\"#pic\"/></svg>Pustaka media</a>\n<a href=\"#tautan\"><svg viewBox=\"0 0 24 24\"><use href=\"#chain\"/></svg>Tautan singkat</a>\n<small>Aktivitas</small>\n<a href=\"#komentar\"><svg viewBox=\"0 0 24 24\"><use href=\"#chat\"/></svg>Kotak masuk</a>\n<a href=\"#linimasa\"><svg viewBox=\"0 0 24 24\"><use href=\"#dash\"/></svg>Linimasa</a>\n<a href=\"#statistik\"><svg viewBox=\"0 0 24 24\"><use href=\"#chart\"/></svg>Statistik</a>\n<a href=\"#akun\"><svg viewBox=\"0 0 24 24\"><use href=\"#sync\"/></svg>Koneksi akun</a>\n</nav>\n<div class=\"owner platform\"><span class=\"avatar\"><svg viewBox=\"0 0 24 24\"><use href=\"#dash\"/></svg></span><div><!--{{workspace}}-->Kopi Sore<!--/--><br><small>Ruang kerja</small></div></div>\n</header>\n<main id=\"utama\" tabindex=\"-1\">\n<p role=\"status\" aria-live=\"polite\" id=\"pesan\"><!--{{feedback}}-->Mode contoh \u00b7 Perubahan hanya tersimpan sementara. Tidak ada unggahan yang dikirim.<!--/--></p>\n<section class=\"home\" id=\"dasbor\">\n<div class=\"row\"><div><h1>Dasbor</h1><p>Konten tayang, urusan beres.</p></div>\n<div class=\"row date\"><svg viewBox=\"0 0 24 24\"><use href=\"#date\"/></svg><!--{{today}}--><time id=\"hari\" datetime=\"2026-12-29\">Selasa, 29 Desember 2026</time><!--/--><b class=\"badge blue\">WIB</b></div></div>\n<div class=\"stats\">\n<div class=\"card stat blue\"><i><svg viewBox=\"0 0 24 24\"><use href=\"#date\"/></svg></i><div><p>Terjadwal</p><strong data-total=\"terjadwal\"><!--{{scheduled}}-->3<!--/--></strong></div></div>\n<div class=\"card stat green\"><i><svg viewBox=\"0 0 24 24\"><use href=\"#ok\"/></svg></i><div><p>Terbit</p><strong data-total=\"terbit\"><!--{{published}}-->1<!--/--></strong></div></div>\n<div class=\"card stat gold\"><i><svg viewBox=\"0 0 24 24\"><use href=\"#edit\"/></svg></i><div><p>Draf</p><strong data-total=\"draf\"><!--{{drafts}}-->1<!--/--></strong></div></div>\n<div class=\"card stat red\"><i><svg viewBox=\"0 0 24 24\"><use href=\"#warn\"/></svg></i><div><p>Gagal</p><strong data-total=\"gagal\"><!--{{failed}}-->1<!--/--></strong></div></div>\n</div>\n<div class=\"panels\">\n<section class=\"card queue\" id=\"antrean\">\n<div class=\"row\"><h2>Antrean konten</h2>\n<form class=\"row\" method=\"get\" action=\"#antrean\" id=\"filters\">\n<label for=\"filter\" class=\"sr\">Filter status</label>\n<select id=\"filter\" name=\"status\"><option value=\"\">Semua status</option><option>Terjadwal</option><option>Terbit</option><option>Draf</option><option>Gagal</option></select>\n<button>Terapkan</button></form></div>\n<form id=\"queue\" method=\"post\" action=\"/antrean\">\n<input type=\"hidden\" name=\"csrf\" value=\"{{csrfToken}}\">\n<input type=\"hidden\" name=\"confirmed\" value=\"0\">\n<table aria-label=\"Antrean konten\"><thead><tr><th>Konten</th><th>Jadwal (WIB)</th><th>Status</th><th>Aksi</th></tr></thead>\n<tbody id=\"rows\">\n<!--{{queueRows}}-->\n<tr data-status=\"terjadwal\"><td><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#tt\"/></svg><div><b>Es kopi susu gula aren</b><small>TikTok</small></div></div></td><td><a href=\"#kalender\" data-id=\"1\" title=\"Ubah jadwal\">30 Des 2026<small>09.00</small></a></td><td><span class=\"badge blue\">Terjadwal</span></td><td><button name=\"hapus\" value=\"1\" class=\"icon\" aria-label=\"Hapus es kopi\"><svg viewBox=\"0 0 24 24\"><use href=\"#bin\"/></svg></button></td></tr>\n<tr data-status=\"terjadwal\"><td><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#insta\"/></svg><div><b>Promo akhir tahun</b><small>Instagram</small></div></div></td><td><a href=\"#kalender\" data-id=\"2\">31 Des 2026<small>16.30</small></a></td><td><span class=\"badge blue\">Terjadwal</span></td><td><button name=\"hapus\" value=\"2\" class=\"icon\" aria-label=\"Hapus promo\"><svg viewBox=\"0 0 24 24\"><use href=\"#bin\"/></svg></button></td></tr>\n<tr data-status=\"terjadwal\"><td><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#fb\"/></svg><div><b>Jam buka tahun baru</b><small>Fanspage</small></div></div></td><td><a href=\"#kalender\" data-id=\"3\">1 Jan 2027<small>07.00</small></a></td><td><span class=\"badge blue\">Terjadwal</span></td><td><button name=\"hapus\" value=\"3\" class=\"icon\" aria-label=\"Hapus jam buka\"><svg viewBox=\"0 0 24 24\"><use href=\"#bin\"/></svg></button></td></tr>\n<tr data-status=\"gagal\"><td><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#insta\"/></svg><div><b>Menu favorit minggu ini</b><small>Instagram sedang sibuk.</small></div></div></td><td>29 Des 2026<small>08.00</small></td><td><span class=\"badge red\">Gagal</span><button name=\"ulang\" value=\"4\" class=\"link\">Coba lagi</button></td><td><button name=\"hapus\" value=\"4\" class=\"icon\" aria-label=\"Hapus menu favorit\"><svg viewBox=\"0 0 24 24\"><use href=\"#bin\"/></svg></button></td></tr>\n<tr data-status=\"draf\"><td><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#threads\"/></svg><div><b>Kopi panas atau dingin?</b><small>Threads</small></div></div></td><td>Belum diatur</td><td><span class=\"badge gold\">Draf</span></td><td><button name=\"hapus\" value=\"5\" class=\"icon\" aria-label=\"Hapus jajak pendapat\"><svg viewBox=\"0 0 24 24\"><use href=\"#bin\"/></svg></button></td></tr>\n<tr data-status=\"terbit\"><td><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#tt\"/></svg><div><b>Di balik meja barista</b><small>TikTok</small></div></div></td><td>28 Des 2026<small>15.00</small></td><td><span class=\"badge green\">Terbit</span></td><td><button name=\"hapus\" value=\"6\" class=\"icon\" aria-label=\"Hapus riwayat barista\"><svg viewBox=\"0 0 24 24\"><use href=\"#bin\"/></svg></button></td></tr>\n<!--/-->\n</tbody></table>\n<p id=\"empty\" role=\"status\" hidden>Tidak ada konten dengan status ini.</p>\n</form>\n</section>\n<aside class=\"stack\" id=\"akun\" aria-label=\"Akun sosial\">\n<section class=\"card profile\">\n<div class=\"platform\"><span class=\"app\"><svg viewBox=\"0 0 24 24\"><use href=\"#tt\"/></svg></span><div><small>Akun TikTok</small><b>@<!--{{username}}-->kopisore.id<!--/--></b></div></div>\n<dl class=\"numbers\">\n<div><dt>Pengikut</dt><dd><!--{{followers}}-->12.840<!--/--></dd></div>\n<div><dt>Mengikuti</dt><dd><!--{{following}}-->386<!--/--></dd></div>\n<div><dt>Suka</dt><dd><!--{{likes}}-->96.250<!--/--></dd></div>\n<div><dt>Video</dt><dd><!--{{videos}}-->142<!--/--></dd></div>\n</dl>\n<a class=\"reconnect\" href=\"/hubungkan/tiktok\">Hubungkan ulang TikTok</a>\n</section>\n<section class=\"card connect\"><h2>Koneksi platform</h2>\n<!--{{connections}}-->\n<div class=\"row\"><span class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#tt\"/></svg>TikTok</span><div><span class=\"badge green\">Terhubung</span><a class=\"icon\" href=\"/hubungkan/tiktok\" aria-label=\"Hubungkan ulang TikTok\" title=\"Hubungkan ulang TikTok\"><svg viewBox=\"0 0 24 24\"><use href=\"#sync\"/></svg></a></div></div>\n<div class=\"row\"><span class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#insta\"/></svg>Instagram</span><div><span class=\"badge green\">Terhubung</span><a class=\"icon\" href=\"/hubungkan/instagram\" aria-label=\"Hubungkan ulang Instagram\" title=\"Hubungkan ulang Instagram\"><svg viewBox=\"0 0 24 24\"><use href=\"#sync\"/></svg></a></div></div>\n<div class=\"row\"><span class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#threads\"/></svg>Threads</span><div><span class=\"badge green\">Terhubung</span><a class=\"icon\" href=\"/hubungkan/threads\" aria-label=\"Hubungkan ulang Threads\" title=\"Hubungkan ulang Threads\"><svg viewBox=\"0 0 24 24\"><use href=\"#sync\"/></svg></a></div></div>\n<div class=\"row\"><span class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#fb\"/></svg>Fanspage</span><div><span class=\"badge green\">Terhubung</span><a class=\"icon\" href=\"/hubungkan/fanspage\" aria-label=\"Hubungkan ulang Fanspage\" title=\"Hubungkan ulang Fanspage\"><svg viewBox=\"0 0 24 24\"><use href=\"#sync\"/></svg></a></div></div>\n<!--/-->\n</section>\n</aside>\n</div>\n</section>\n<section class=\"view\" id=\"kalender\">\n<h1>Kalender konten</h1>\n<div class=\"card stack\">\n<div class=\"row\" id=\"tools\" hidden>\n<div class=\"row\"><button id=\"prev\" aria-label=\"Periode sebelumnya\">\u2039</button><h2 id=\"period\" aria-live=\"polite\"></h2><button id=\"next\" aria-label=\"Periode berikutnya\">\u203a</button></div>\n<div class=\"row\"><button id=\"now\">Hari ini</button><button id=\"month\" aria-pressed=\"true\">Bulan</button><button id=\"week\" aria-pressed=\"false\">Minggu</button></div>\n</div>\n<p id=\"hint\" role=\"status\">Pilih konten dan waktu baru untuk mengubah jadwal dalam WIB.</p>\n<div id=\"cal\" hidden></div>\n<form id=\"ubah\" method=\"post\" action=\"/jadwal\" class=\"grid\">\n<input type=\"hidden\" name=\"csrf\" value=\"{{csrfToken}}\">\n<div><label for=\"item\">Konten terjadwal</label>\n<select id=\"item\" name=\"id\" required><option value=\"\">Pilih konten</option>\n<!--{{calendarItems}}-->\n<option value=\"1\" data-at=\"2026-12-30T09:00\">Es kopi susu gula aren \u00b7 TikTok \u00b7 30 Des 09.00</option>\n<option value=\"2\" data-at=\"2026-12-31T16:30\">Promo akhir tahun \u00b7 Instagram \u00b7 31 Des 16.30</option>\n<option value=\"3\" data-at=\"2027-01-01T07:00\">Jam buka tahun baru \u00b7 Fanspage \u00b7 1 Jan 07.00</option>\n<!--/-->\n</select></div>\n<div><label for=\"newAt\">Jadwal baru (WIB)</label><input id=\"newAt\" type=\"datetime-local\" name=\"at\" required></div>\n<button class=\"primary\">Simpan jadwal</button>\n</form>\n</div>\n</section>\n<section class=\"view\" id=\"ide\"><h1>Papan ide</h1><div class=\"grid board\">\n<!--{{ideas}}-->\n<section class=\"card stack\"><h2>Ide</h2><article>Seri kenalan dengan petani kopi</article><article>Rekomendasi biji kopi lokal</article></section>\n<section class=\"card stack\"><h2>Draf</h2><article>Kopi panas atau dingin?</article></section>\n<section class=\"card stack\"><h2>Siap</h2><article>Resep kopi susu tanpa alat khusus</article></section>\n<!--/--></div></section>\n<section class=\"view\" id=\"media\"><h1>Pustaka media</h1><div class=\"grid media\">\n<!--{{media}}-->\n<article class=\"card\"><svg viewBox=\"0 0 24 24\"><use href=\"#pic\"/></svg><b>kopi-aren.jpg</b><p>1080 \u00d7 1350 \u00b7 284 KB</p></article>\n<article class=\"card\"><svg viewBox=\"0 0 24 24\"><use href=\"#pic\"/></svg><b>barista.jpg</b><p>1080 \u00d7 1080 \u00b7 196 KB</p></article>\n<!--/--></div></section>\n<section class=\"view\" id=\"tautan\"><h1>Tautan singkat</h1><div class=\"card board\">\n<!--{{links}}-->\n<article class=\"row\"><div><b>Menu lengkap</b><p>/r/menu</p></div><b>182 klik</b></article>\n<article class=\"row\"><div><b>Voucher pelanggan baru</b><p>/r/hemat</p></div><b>63 klik</b></article>\n<!--/--></div></section>\n<section class=\"view\" id=\"komentar\"><h1>Kotak masuk</h1><div class=\"card board\">\n<!--{{comments}}-->\n<article><b>@ayu \u00b7 TikTok</b><p>Bisa ganti susu oat?</p></article>\n<article><b>@putra \u00b7 Instagram</b><p>Promonya sampai hari apa, Kak?</p></article>\n<article><b>Rani \u00b7 Fanspage</b><p>Sudah coba kemarin, enak!</p></article>\n<!--/--></div></section>\n<section class=\"view\" id=\"linimasa\"><h1>Linimasa</h1>\n<!--{{feed}}-->\n<article class=\"card stack\"><div class=\"platform\"><svg viewBox=\"0 0 24 24\"><use href=\"#tt\"/></svg>TikTok \u00b7 28 Des 2026</div><h2>Di balik meja barista</h2><p>Dari giling biji sampai tuang susu, begini cara kami menyiapkan kopi favoritmu.</p><small>328 suka \u00b7 16 komentar</small></article>\n<!--/--></section>\n<section class=\"view\" id=\"statistik\"><h1>Statistik</h1>\n<!--{{statistics}}-->\n<h2>7 hari terakhir</h2><div class=\"grid\"><div class=\"card\"><p>Tayangan</p><h2>18.640</h2></div><div class=\"card\"><p>Interaksi</p><h2>1.205</h2></div><div class=\"card\"><p>Klik tautan</p><h2>245</h2></div></div>\n<!--/--></section>\n<dialog id=\"buat\" open aria-labelledby=\"judul\">\n<form class=\"stack\" id=\"post\" action=\"{{formAction}}\" method=\"{{formMethod}}\">\n<input type=\"hidden\" name=\"csrf\" value=\"{{csrfToken}}\">\n<div class=\"row\"><h2 id=\"judul\">Buat post</h2><a href=\"#dasbor\" id=\"close\" class=\"btn icon\" aria-label=\"Tutup komposer\"><svg viewBox=\"0 0 24 24\"><path d=\"m6 6 12 12M6 18 18 6\"/></svg></a></div>\n<fieldset><legend>Pilih akun tujuan</legend>\n<div class=\"choices\" id=\"accounts\">\n<!--{{accounts}}-->\n<label class=\"choice\"><input type=\"checkbox\" name=\"accounts\" value=\"tt\" checked><svg viewBox=\"0 0 24 24\"><use href=\"#tt\"/></svg><span>TikTok<br><small>@kopisore.id</small></span></label>\n<label class=\"choice\"><input type=\"checkbox\" name=\"accounts\" value=\"insta\"><svg viewBox=\"0 0 24 24\"><use href=\"#insta\"/></svg><span>Instagram<br><small>@kopisore.id</small></span></label>\n<label class=\"choice\"><input type=\"checkbox\" name=\"accounts\" value=\"threads\"><svg viewBox=\"0 0 24 24\"><use href=\"#threads\"/></svg><span>Threads<br><small>@kopisore.id</small></span></label>\n<label class=\"choice\"><input type=\"checkbox\" name=\"accounts\" value=\"fb\"><svg viewBox=\"0 0 24 24\"><use href=\"#fb\"/></svg><span>Fanspage<br><small>Kopi Sore</small></span></label>\n<!--/-->\n</div></fieldset>\n<div class=\"composer\">\n<div class=\"stack\">\n<fieldset><legend>Teks konten</legend>\n<div id=\"tabs\" class=\"tabs\" role=\"group\" aria-label=\"Versi teks\" hidden></div>\n<div id=\"texts\">\n<div><label for=\"caption\">Semua akun</label><textarea name=\"caption\" id=\"caption\" rows=\"4\" maxlength=\"500\" placeholder=\"Tulis caption dan tagar di sini\u2026\" required></textarea></div>\n<!--{{overrides}}-->\n<div><label for=\"ct\">TikTok</label><textarea id=\"ct\" name=\"caption_tt\" rows=\"4\" maxlength=\"500\"></textarea></div>\n<div><label for=\"ci\">Instagram</label><textarea id=\"ci\" name=\"caption_insta\" rows=\"4\" maxlength=\"500\"></textarea></div>\n<div><label for=\"ch\">Threads</label><textarea id=\"ch\" name=\"caption_threads\" rows=\"4\" maxlength=\"500\"></textarea></div>\n<div><label for=\"cf\">Fanspage</label><textarea id=\"cf\" name=\"caption_fb\" rows=\"4\" maxlength=\"500\"></textarea></div>\n<!--/-->\n</div>\n<div class=\"row\"><small>Kosongkan untuk memakai teks \u201cSemua\u201d.</small><small id=\"count\">Maks. 500 karakter</small></div></fieldset>\n<div><label for=\"url\">URL foto JPEG</label><input id=\"url\" type=\"url\" name=\"photo\" pattern=\"https://.+[.][jJ][pP][eE]?[gG]([?#].*)?\" title=\"Gunakan tautan HTTPS berakhiran .jpg atau .jpeg\" placeholder=\"https://contoh.id/foto.jpg\" required></div>\n<div class=\"grid\">\n<div><label for=\"at\">Jadwal (WIB)</label><input type=\"datetime-local\" id=\"at\" name=\"at\"></div>\n<div><label for=\"privacy\">Privasi</label><select id=\"privacy\" name=\"privacy\" required>\n<option value=\"\">Pilih privasi</option>\n<!--{{privacyOptions}}--><option value=\"SELF_ONLY\">Hanya saya (TikTok)</option><option value=\"PUBLIC_TO_EVERYONE\">Publik</option><!--/-->\n</select></div>\n</div>\n</div>\n<section class=\"preview\"><h2>Pratinjau</h2><figure class=\"card\"><b id=\"target\">Akun tujuan</b>\n<div class=\"photo\" id=\"photo\"><svg viewBox=\"0 0 24 24\"><use href=\"#pic\"/></svg></div>\n<figcaption id=\"copy\">Teks dan foto akan muncul di sini.</figcaption></figure>\n<small id=\"load\" role=\"status\"></small></section>\n</div>\n<p id=\"error\" role=\"alert\" aria-live=\"assertive\"></p>\n<div class=\"actions\"><button name=\"aksi\" value=\"draf\" formnovalidate>Simpan draf</button><button name=\"aksi\" value=\"sekarang\">Sekarang</button><button class=\"primary\" name=\"aksi\" value=\"jadwal\"><svg viewBox=\"0 0 24 24\"><use href=\"#date\"/></svg>Jadwalkan</button></div>\n</form>\n</dialog>\n</main>\n<script>\nconst $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s))\nconst el=(name,text)=>{const n=document.createElement(name);n.textContent=text;return n}\nconst menu=$('menu'), post=$('post'), modal=$('buat'), filter=$('filter')\nconst demo=post.getAttribute('action').startsWith('{')\nfunction nav(){\n  menu.setAttribute('aria-expanded','false')\n  for(const a of all('nav a')){\n    const active=a.hash===(location.hash||'#dasbor')\n    a.classList.toggle('active',active)\n    if(active)a.setAttribute('aria-current','location')\n    else a.removeAttribute('aria-current')\n  }\n}\nmenu.hidden=false\nmenu.onclick=()=>menu.setAttribute('aria-expanded',menu.getAttribute('aria-expanded')!=='true')\n$('nav').onclick=nav\nwindow.addEventListener('hashchange',nav)\nnav()\nif(modal.showModal){\n  modal.close()\n  $('buatLink').onclick=e=>{e.preventDefault();nav();modal.showModal()}\n  $('close').onclick=e=>{e.preventDefault();modal.close()}\n  if(location.hash==='#buat'){history.replaceState(null,'','#dasbor');modal.showModal()}\n}\nfunction filterRows(){\n  let count=0\n  for(const r of $('rows').rows){\n    r.hidden=!!filter.value && r.dataset.status!==filter.value.toLowerCase()\n    if(!r.hidden)count++\n  }\n  $('empty').hidden=count>0\n}\nif(!new URLSearchParams(location.search).has('status')){\n  $('filters').onsubmit=e=>{e.preventDefault();filterRows()}\n  $('filters').querySelector('button').hidden=true\n  filter.onchange=filterRows\n}\nfilterRows()\n\nconst chosen=()=>all('#accounts input:checked:not(:disabled)')\nconst field=id=>post.elements.namedItem(id?'caption_'+id:'caption')\nconst caption=id=>field(id).value.trim()||field('').value.trim()\nlet current=''\nfunction preview(){\n  const box=field(current)\n  $('count').textContent=box.value.length+' / '+box.maxLength\n  $('copy').textContent=caption(current)||'Teks konten akan muncul di sini.'\n  $('target').textContent=chosen().filter(a=>!current||current===a.value).map(a=>field(a.value).labels[0].textContent+' '+a.labels[0].querySelector('small').textContent).join(' \u00b7 ')||'Pilih akun'\n}\nfunction tab(id){\n  current=id\n  for(const box of all('#texts textarea')){\n    box.parentElement.hidden=box!==field(id)\n    box.labels[0].className='sr'\n  }\n  for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.value===id)\n  preview()\n}\nfunction accounts(){\n  const tabs=$('tabs')\n  tabs.hidden=false\n  tabs.replaceChildren()\n  for(const id of ['',...chosen().map(a=>a.value)]){\n    const b=el('button',id?field(id).labels[0].textContent:'Semua')\n    b.type='button'\n    b.value=id\n    b.onclick=()=>tab(id)\n    tabs.append(b)\n  }\n  tab('')\n}\n$('accounts').onchange=accounts\n$('texts').oninput=preview\nfield('').required=false\naccounts()\nconst url=$('url'),photo=$('photo'),blank=photo.firstElementChild\nlet timer,version=0\nurl.oninput=()=>{\n  const v=++version\n  clearTimeout(timer)\n  photo.replaceChildren(blank)\n  $('load').textContent=url.value&&!url.validity.valid?'Gunakan URL HTTPS berakhiran .jpg atau .jpeg.':''\n  if(!url.validity.valid)return\n  timer=setTimeout(()=>{\n    const img=new Image()\n    img.referrerPolicy='no-referrer'\n    img.alt='Pratinjau foto unggahan'\n    $('load').textContent='Memuat foto\u2026'\n    img.onload=()=>{if(v===version){photo.replaceChildren(img);$('load').textContent=''}}\n    img.onerror=()=>{if(v===version)$('load').textContent='Foto tidak bisa dimuat. Periksa akses tautan.'}\n    img.src=url.value\n  },350)\n}\nconst wib=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16)\npost.onsubmit=e=>{\n  const action=e.submitter?.value||'jadwal',list=chosen(),at=$('at').value\n  let msg=''\n  if(!list.length)msg='Pilih setidaknya satu akun terhubung.'\n  else if(list.some(a=>!caption(a.value)))msg='Lengkapi teks untuk setiap akun atau isi tab Semua.'\n  else if(action!=='draf'&&$('privacy').value==='SELF_ONLY'&&list.some(a=>a.value!=='tt'))msg='Hanya saya berlaku untuk TikTok saja. Pisahkan unggahan akun lain.'\n  else if(action==='jadwal'&&at<=wib())msg='Pilih tanggal dan jam setelah waktu sekarang dalam WIB.'\n  $('error').textContent=msg\n  if(msg||demo)e.preventDefault()\n  if(!msg&&demo)simulate(action,list,at)\n}\n\nconst cal=$('cal'), item=$('item'), newAt=$('newAt'), today=$('hari').dateTime\nconst iso=d=>d.toISOString().slice(0,10)\nconst fmt=(d,opts)=>d.toLocaleDateString('id-ID',{timeZone:'UTC',...opts})\nlet cursor=new Date(today),weekly=false,drag=''\nfunction move(n){\n  if(weekly)cursor.setUTCDate(cursor.getUTCDate()+7*n)\n  else cursor.setUTCMonth(cursor.getUTCMonth()+n,1)\n  draw()\n}\nfunction pick(id,day){\n  newAt.setCustomValidity('')\n  item.value=id\n  const at=item.selectedOptions[0]?.dataset.at\n  newAt.value=at?(day||at.slice(0,10))+at.slice(10):''\n  if(at)newAt.focus()\n}\nfunction draw(){\n  const first=new Date(cursor)\n  if(!weekly)first.setUTCDate(1)\n  first.setUTCDate(first.getUTCDate()-(first.getUTCDay()+6)%7)\n  const end=new Date(first)\n  if(weekly)end.setUTCDate(first.getUTCDate()+6)\n  else end.setUTCFullYear(cursor.getUTCFullYear(),cursor.getUTCMonth()+1,0)\n  const short={day:'numeric',month:'short'}\n  $('period').textContent=weekly?fmt(first,short)+' \u2013 '+fmt(end,{...short,year:'numeric'}):fmt(cursor,{month:'long',year:'numeric'})\n  $('week').setAttribute('aria-pressed',weekly)\n  $('month').setAttribute('aria-pressed',!weekly)\n  cal.replaceChildren()\n  for(const name of ['Sen','Sel','Rab','Kam','Jum','Sab','Min'])cal.append(el('b',name))\n  for(let d=new Date(first);d<=end||d.getUTCDay()!==1;d.setUTCDate(d.getUTCDate()+1)){\n    const key=iso(d), cell=el('div',''), time=el('time',d.getUTCDate())\n    cell.className='day'+(!weekly&&d.getUTCMonth()!==cursor.getUTCMonth()?' out':'')\n    time.dateTime=key\n    if(key===today)time.setAttribute('aria-current','date')\n    cell.append(time)\n    for(const opt of item.options){\n      if(!opt.dataset.at?.startsWith(key))continue\n      const b=el('button',opt.dataset.at.slice(11,16))\n      b.className='event'\n      b.append(el('span',opt.text.split(' \u00b7 ')[0]))\n      b.title=opt.text\n      b.setAttribute('aria-label',b.textContent+' \u00b7 Ubah jadwal \u00b7 '+opt.text)\n      b.draggable=true\n      b.ondragstart=e=>{drag=opt.value;e.dataTransfer.setData('text/plain',drag)}\n      b.ondragend=()=>{drag='';all('.drop').forEach(n=>n.classList.remove('drop'))}\n      b.onclick=()=>pick(opt.value)\n      cell.append(b)\n    }\n    cell.ondragover=e=>{if(drag){e.preventDefault();cell.classList.add('drop')}}\n    cell.ondragleave=()=>cell.classList.remove('drop')\n    cell.ondrop=e=>{e.preventDefault();if(drag)pick(drag,key)}\n    cal.append(cell)\n  }\n}\n$('tools').hidden=cal.hidden=false\n$('hint').textContent='Seret konten ke tanggal lain atau pilih konten untuk mengedit. Tekan Simpan jadwal untuk menerapkan perubahan.'\n$('prev').onclick=()=>move(-1)\n$('next').onclick=()=>move(1)\n$('now').onclick=()=>{cursor=new Date(today);draw()}\n$('week').onclick=()=>{weekly=true;draw()}\n$('month').onclick=()=>{weekly=false;draw()}\nitem.onchange=()=>pick(item.value)\n$('rows').onclick=e=>{\n  const link=e.target.closest('[data-id]')\n  if(link)setTimeout(()=>pick(link.dataset.id),0)\n}\ndraw()\n$('queue').onsubmit=e=>{\n  const b=e.submitter\n  if(!b)return e.preventDefault()\n  if(b.name==='hapus'){\n    if(!confirm('Hapus dari antrean? Konten yang sudah tayang tetap ada di platform.'))return e.preventDefault()\n    $('queue').elements.confirmed.value='1'\n  }\n  if(!demo)return\n  e.preventDefault()\n  const r=b.closest('tr')\n  if(b.name==='hapus'){\n    Array.from(item.options).find(o=>o.value===b.value)?.remove()\n    r.remove()\n  }else{\n    r.cells[1].textContent=wib().replace('T',' ')\n    r.dataset.status='terbit'\n    r.cells[2].replaceChildren(badge('terbit'))\n    r.querySelector('small').textContent='Instagram'\n  }\n  refresh()\n}\n$('ubah').onsubmit=e=>{\n  if(newAt.value<=wib()){\n    e.preventDefault()\n    newAt.setCustomValidity('Jadwal baru harus setelah waktu sekarang dalam WIB.')\n    newAt.reportValidity()\n    return\n  }\n  if(!demo)return\n  e.preventDefault()\n  const opt=item.selectedOptions[0]\n  const row=all('#rows tr').find(r=>r.querySelector('[data-id]')?.dataset.id===item.value)\n  schedule(row,opt,newAt.value)\n  cursor=new Date(newAt.value.slice(0,10))\n  refresh()\n  $('hint').textContent='Jadwal simulasi diperbarui sampai halaman dimuat ulang.'\n}\nnewAt.oninput=()=>newAt.setCustomValidity('')\n\n// Simulasi lokal hanya saat atribut action belum diganti Worker.\nfunction badge(status){\n  const b=el('span',status[0].toUpperCase()+status.slice(1))\n  b.className='badge '+({draf:'gold',terbit:'green',terjadwal:'blue'})[status]\n  return b\n}\nfunction schedule(r,opt,at){\n  const label=fmt(new Date(at.slice(0,10)),{day:'numeric',month:'short',year:'numeric'})\n  const a=el('a',label)\n  a.href='#kalender'\n  a.dataset.id=opt.value\n  a.append(el('small',at.slice(11)))\n  r.cells[1].replaceChildren(a)\n  opt.dataset.at=at\n  opt.text=[r.querySelector('b').textContent,r.querySelector('small').textContent,label,at.slice(11)].join(' \u00b7 ')\n}\nfunction refresh(){\n  for(const n of all('[data-total]'))n.textContent=all('#rows tr').filter(r=>r.dataset.status===n.dataset.total).length\n  filterRows()\n  draw()\n}\nlet seq=6\nconst sample=demo?$('rows').rows[0].cloneNode(true):null\nfunction simulate(action,list,at){\n  for(const a of list){\n    const r=sample.cloneNode(true), id=String(++seq)\n    const status={draf:'draf',sekarang:'terbit',jadwal:'terjadwal'}[action]\n    r.dataset.status=status\n    r.querySelector('b').textContent=caption(a.value)\n    r.querySelector('small').textContent=field(a.value).labels[0].textContent\n    r.querySelector('svg').replaceWith(a.parentElement.querySelector('svg').cloneNode(true))\n    r.querySelector('button').value=id\n    r.querySelector('button').setAttribute('aria-label','Hapus '+caption(a.value))\n    r.cells[2].replaceChildren(badge(status))\n    r.cells[1].textContent=status==='draf'?'Belum diatur':wib().replace('T',' ')\n    if(status==='terjadwal'){\n      const opt=new Option('',id)\n      item.add(opt)\n      schedule(r,opt,at)\n      cursor=new Date(at.slice(0,10))\n    }\n    $('rows').prepend(r)\n  }\n  post.reset()\n  accounts()\n  url.oninput()\n  modal.close()\n  filter.value=''\n  refresh()\n  location.hash='antrean'\n}\nif(demo){\n  all('.connect a,.reconnect').forEach(a=>a.onclick=e=>{e.preventDefault();alert('Hubungkan akun melalui Worker setelah OAuth dikonfigurasi.')})\n}\n</script>\n</body>\n</html>\n";
const LOGO_JPG_BASE64 = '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AKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigDmPHngDwl8SvCE/hrxlo0Go2EoyA4w8LdnjfqjD1Ffmx8f/2TfFvwgkn8RaE83iDwhuz9sRMz2QPadR2/6aDj1xX6nd6ZLBDcQSQXESSxSKUeORQysp6gg9RW1KtKm9NiJ01I/C8KcAmivub9pb9jcW0d749+EOnkxDdNfeHYhkr3aS2H6mP/AL59K+GZMrIVKkEHBBGCD6V61OpGcbxOKUHF2YlFJS1RIh60lKaSqEKDS02lBpNALSHpS0UhiCloooAKQ0tNpoTCiiimIKKKKAHCimjrTqQxpoo70UxBRRRQACnUg6UtA0FFFFAwpp606m0hMKKKKYgooooAKKKKACiiigAoop3akOw2ilIpKYgooooAKdTR1p1JjQUUUUDENFBooQmAPNHekpfSgANJRRTEFFFFABRRRQNBRRRQMKKKKBWCiiigQUUUUAFFFFA7BRRRQFgooooEFFFFABRRRQO4UUUUCCnU0dadSY0FFHSkJpDAHJr6g/YQ8OR6t+09PrEse5dH0mWdD6PIwjH6bq+Xua+3/wDgnXZBte8e6iQNywWcAPsS7H+lY4iVqbNKK95H3uDxiik6UteOdwUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUdqSgBaKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAo6UUUAIcnvXxr+1Z+yXB4nt734k/DLTli11AZ9R0iBcLfgcmSIdBL3I6P9ev2XSYyaunUcHdEyipKzPwrCushR1KspKsrDBBHUEdj7Upr70/bF/Zkhks774vfD/TttwmZtc0y3TiVe9zGo/iH8YHUfN1Bz8EhiTx09q9ilUjUjdHDODi7MU80lFFakhRRRQJjqKQUtSMKCaQmkp2FcXNJRS9aNg3EooPWimIKKKKAClzSUUAFFFFABRRRQAo6UtNozQO46iiilcYUmKWii4CYoxS0UXFYbRSnFGKLhYSiiimIKKKKAAU6m0opMaFpDS0hoBiUUUUxCjrS0gpaTGgooopDENFBopoTE70vekpe4oASig0UwCiiigYUUUUAFFFFArhRRRQFwooooBhRRRQIKKKKB3CiiigYUUUUEhRRRQAUUUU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p8J/g3Lp+kXITxPrqPaWAU/NbpjEk+P9kHC/7RHoa/KthhiSST1JJyTXd/GL4oa38Xfi3qPjLVi8ccreVZWhbItbdT8kY9+5Pck1wZOa9ihS9nC3U4Kk+eV+gUUdqK2IEPSkp3Wm0ITCiiimAUooA4pe9JsLBRRRSGB6U2nUhFNCE70UYopgFFFGKBBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFA7hRRRQCCiiigYUUUUCYuKSlHSgilcLCd6KKKYgooooAKKKB1oAXGKKWikgYn8VL3pP4qWkNCGkpT0pKaBhRRRTGFFFFIAoooosAUUUUgCiiigAooooAKKKKACiiiqAKKKKACiiigVwooopNDCiiikAUUUU0AUUUUwFFfc//BOn/W+P/rZ/yevhgda+6f8AgnXxL4/+tn/J65sV/DZrQ+I+7KKKK8g7QooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACkpaKAAUGiigApKWjvQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAlLRRQAUUUUAFFFFABRRSUAFLRRQAUUUUAFFFFABRRRQAUUHimlsDJIAFACSskMTSyuqRoCzMxwFA6knsK/Mz9rX9o3/haXiw+CvCl23/CIaVMczIcDUZ148z/AK5ryF9eW9K9A/a7/akj1YXnwo+HOo7rIEw6zq1u/ExHW3iYfw9mYdfujvXxEygHivSwuHcf3kjkrVb+6hXIZqbSUZrtvc59g70tNpR0oYIWkNLTTQgYUUUUxDu1FIDS1JQUUUUAFFFIelAARSU6incVhAKWiikMQjikpTSU0JhRRRTEFFFAFAC4oNLSGkMSiiimIKKKKACiiigaCiiigdwpR1pKdSYgooopDExSU6kxTTE0JRRRTEFHelFLSuOwGikNFCEwHWlpB1paQ0IelJSmkpoAooopjCiiigVwooooGFFFFJgFFFFIAooooAKKKKACiiimgCiiimAUUUUBYKKKKACiiikAUUUUgCiiimgFHWvun/gnUR5nj8e9n/J6+Fa+5/8AgnV/r/H/AP25/wAnrnxX8NmtD4j7voooryDtCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigApKWigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKSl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';
const LOGO_PNG_BASE64 = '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';
const SETTINGS_CSS = "/*\n * BeresKonten \u2022 Pengaturan\n * Muat setelah gaya bawaan page() di Worker. Bagian 09 menangani HTML tanpa kelas.\n * Untuk tampilan baru, gunakan .bk-settings pada body atau pembungkus.\n * .bk-shell berisi .bk-topbar, .bk-backdrop, .bk-sidebar dan main.bk-main.\n * Letakkan modal dan toast di dalam .bk-settings, di luar panel yang bergulir.\n */\n\n/* 01. Token merek, warna semantik, tipografi dan ukuran */\n:root {\n  --bk-navy-50: #f2f5fa;\n  --bk-navy-100: #e5eaf4;\n  --bk-navy-300: #9eaecb;\n  --bk-navy-500: #536b99;\n  --bk-navy-700: #304775;\n  --bk-navy-800: #1C2C50;\n  --bk-navy-900: #121e39;\n  --bk-pink-50: #fff0f6;\n  --bk-pink-100: #ffdce9;\n  --bk-pink-300: #fb93b9;\n  --bk-pink-500: #EC4380;\n  --bk-pink-600: #ca2866;\n  --bk-pink-700: #ab184f;\n  --bk-pink-800: #87133e;\n  --bk-navy: var(--bk-navy-800);\n  --bk-pink: var(--bk-pink-500);\n\n  --bk-surface: #fff;\n  --bk-canvas: #f5f7fb;\n  --bk-line: #e1e6ef;\n  --bk-border: #79869e;\n  --bk-muted: #53617b;\n  --bk-text: #273650;\n  --bk-success: #066549;\n  --bk-success-bg: #e2f7ee;\n  --bk-warning: #824600;\n  --bk-warning-bg: #fff3d5;\n  --bk-danger: #ad2334;\n  --bk-danger-bg: #ffedef;\n  --bk-info: #194f9d;\n  --bk-info-bg: #eaf2ff;\n  --bk-focus: #145dc6;\n\n  --bk-font: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif;\n  --bk-mono: ui-monospace, \"SFMono-Regular\", Consolas, monospace;\n  --bk-xs: .75rem;\n  --bk-sm: .875rem;\n  --bk-base: 1rem;\n  --bk-lg: 1.125rem;\n  --bk-title: clamp(1.5rem, 1.2rem + 1vw, 2rem);\n  --bk-medium: 550;\n  --bk-bold: 700;\n  --bk-leading: 1.55;\n  --bk-tight: 1.25;\n  --bk-space-1: .25rem;\n  --bk-space-2: .5rem;\n  --bk-space-3: .75rem;\n  --bk-space-4: 1rem;\n  --bk-space-5: 1.25rem;\n  --bk-space-6: 1.5rem;\n  --bk-space-8: 2rem;\n  --bk-space-10: 2.5rem;\n  --bk-radius-sm: .5rem;\n  --bk-radius: .75rem;\n  --bk-radius-lg: 1.125rem;\n  --bk-pill: 999px;\n  --bk-shadow: 0 2px 5px #1c2c5008, 0 8px 24px #1c2c5005;\n  --bk-raised: 0 10px 36px #1c2c5026;\n  --bk-scrim: rgb(18 30 57 / 48%);\n  --bk-gutter: clamp(1rem, 3vw, 2.5rem);\n  --bk-inset: clamp(1rem, 2vw, 1.5rem);\n  --bk-sidebar-width: 16rem;\n  --bk-rail-width: 5rem;\n  --bk-content-width: 72rem;\n  --bk-dialog-width: 32rem;\n  --bk-target: max(40px, 2.5rem);\n  --bk-control: max(44px, 2.75rem);\n  --bk-z-sticky: 10;\n  --bk-z-menu: 20;\n  --bk-z-scrim: 30;\n  --bk-z-sidebar: 40;\n  --bk-z-modal: 50;\n  --bk-z-toast: 60;\n  --bk-fast: 150ms;\n  --bk-slide: 220ms;\n  --bk-ease: cubic-bezier(.2, .7, .25, 1);\n  --bk-transition: background-color var(--bk-fast), color var(--bk-fast),\n    border-color var(--bk-fast), box-shadow var(--bk-fast);\n}\n\n/* 02. Dasar khusus pengaturan. Biarkan gaya halaman lain tetap utuh. */\n.bk-settings {\n  margin: 0;\n  color-scheme: light;\n  font: var(--bk-base)/var(--bk-leading) var(--bk-font);\n  color: var(--bk-text);\n  background: var(--bk-canvas);\n  overflow-wrap: anywhere;\n}\n.bk-settings, .bk-settings *, .bk-settings *::before, .bk-settings *::after {\n  box-sizing: border-box;\n}\n.bk-settings :where(h1, h2, h3, p, figure, dl, dd, fieldset, legend, input, button, select, textarea, label) {\n  margin: 0;\n}\n.bk-settings :where(input, button, textarea, select) { font: inherit; color: inherit; }\n.bk-settings :where(button, fieldset, legend, nav) { padding: 0; border: 0; background: none; }\n.bk-settings :where(button, a, summary, [role=\"button\"]) {\n  min-inline-size: var(--bk-target);\n  min-block-size: var(--bk-target);\n}\n.bk-settings :where(a:not([class])) { display: inline-flex; align-items: center; }\n.bk-settings :where(fieldset, main, section, form) { min-inline-size: 0; }\n.bk-settings :where(nav) { margin: 0; border-radius: 0; }\n.bk-settings :where(h1, h2, h3) {\n  color: var(--bk-navy);\n  font-size: var(--bk-lg);\n  line-height: var(--bk-tight);\n  letter-spacing: -.025em;\n}\n.bk-settings :where(a) { color: var(--bk-pink-700); text-underline-offset: .2em; }\n.bk-settings :where(img) { max-inline-size: 100%; }\n.bk-settings :where(code, pre) { font-family: var(--bk-mono); white-space: pre-wrap; }\n.bk-settings :where(button, a, input, select, textarea, [tabindex]) { scroll-margin-block: 5rem 7rem; }\n.bk-settings [hidden] { display: none !important; }\n.bk-settings :focus-visible {\n  outline: 3px solid var(--bk-focus);\n  outline-offset: 2px;\n  box-shadow: 0 0 0 2px var(--bk-surface);\n}\n\n/* 03. Kerangka, identitas, navigasi utama dan subhalaman */\n.bk-shell {\n  display: grid;\n  grid-template-columns: var(--bk-sidebar-width) minmax(0, 1fr);\n  min-block-size: 100vh;\n  min-block-size: 100dvh;\n}\n.bk-topbar, .bk-backdrop, .bk-sidebar__close { display: none; }\n.bk-sidebar {\n  position: sticky;\n  inset-block-start: 0;\n  align-self: start;\n  display: flex;\n  flex-direction: column;\n  gap: var(--bk-space-6);\n  block-size: 100vh;\n  block-size: 100dvh;\n  padding: var(--bk-space-5) var(--bk-space-4);\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  background: var(--bk-surface);\n  border-inline-end: 1px solid var(--bk-line);\n}\n.bk-settings :is(.bk-sidebar__brand, .bk-sidebar__account, .bk-sidebar__item, .bk-subnav__item, .bk-tab) {\n  position: relative;\n  display: flex;\n  align-items: center;\n  gap: var(--bk-space-3);\n  min-block-size: var(--bk-control);\n  min-inline-size: var(--bk-target);\n  padding: var(--bk-space-2) var(--bk-space-3);\n  background: transparent;\n  border: 0;\n  border-radius: var(--bk-radius);\n  font-size: var(--bk-sm);\n  font-weight: 600;\n  color: var(--bk-muted);\n  text-decoration: none;\n  text-align: start;\n  cursor: pointer;\n  transition: var(--bk-transition);\n}\n.bk-settings .bk-sidebar__brand {\n  color: var(--bk-navy);\n  font-size: 1.25rem;\n  font-weight: 800;\n  letter-spacing: -.045em;\n}\n.bk-sidebar__logo { inline-size: 2rem; flex: none; }\n.bk-sidebar__nav, .bk-sidebar__group {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr);\n  gap: var(--bk-space-1);\n}\n.bk-sidebar__nav { gap: var(--bk-space-5); }\n.bk-sidebar__label {\n  padding: var(--bk-space-2) var(--bk-space-3);\n  font-size: var(--bk-xs);\n  font-weight: var(--bk-bold);\n  color: var(--bk-muted);\n  letter-spacing: .08em;\n  text-transform: uppercase;\n}\n.bk-sidebar__icon, .bk-icon {\n  display: inline-grid;\n  place-items: center;\n  flex: none;\n  inline-size: 1.25rem;\n  block-size: 1.25rem;\n}\n.bk-settings .bk-sidebar__account {\n  margin-block-start: auto;\n  background: var(--bk-canvas);\n  border: 1px solid var(--bk-line);\n  color: var(--bk-navy);\n}\n.bk-sidebar__account small, .bk-user small { display: block; color: var(--bk-muted); font-weight: 400; }\n:is(.bk-sidebar__item, .bk-sidebar__account, .bk-subnav__item, .bk-tab):hover {\n  background-color: var(--bk-navy-50);\n  color: var(--bk-navy);\n}\n:is(.bk-sidebar__item, .bk-subnav__item, .bk-tab):is(\n  [aria-current=\"page\"], [aria-selected=\"true\"], .bk-sidebar__item--active, .bk-subnav__item--active, .bk-tab--active\n) {\n  color: var(--bk-pink-700);\n  background: var(--bk-pink-50);\n  font-weight: var(--bk-bold);\n}\n.bk-sidebar__item:is([aria-current=\"page\"], .bk-sidebar__item--active)::before {\n  content: \"\";\n  position: absolute;\n  inset-block: 20%;\n  inset-inline-start: 0;\n  inline-size: 4px;\n  background: var(--bk-pink);\n  border-radius: var(--bk-pill);\n}\n.bk-main {\n  min-inline-size: 0;\n  inline-size: 100%;\n  max-inline-size: var(--bk-content-width);\n  margin: 0 auto;\n  padding: var(--bk-gutter);\n  background: transparent;\n  border: 0;\n  border-radius: 0;\n  box-shadow: none;\n}\n.bk-page-header, .bk-card__header, .bk-card__footer, .bk-save-bar, .bk-pagination,\n.bk-modal__header, .bk-modal__footer {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: var(--bk-space-3);\n}\n.bk-page-header { margin-block-end: var(--bk-space-5); }\n.bk-page-header__title, .bk-page-header h1 { font-size: var(--bk-title); letter-spacing: -.035em; }\n.bk-page-header__description, .bk-card__description { color: var(--bk-muted); margin-block-start: .375rem; }\n.bk-subnav, .bk-tabs {\n  display: flex;\n  align-items: stretch;\n  gap: var(--bk-space-1);\n  padding: .375rem;\n  overflow-x: auto;\n  overscroll-behavior-inline: contain;\n  margin-block-end: var(--bk-space-6);\n  border-block-end: 1px solid var(--bk-line);\n  scrollbar-width: thin;\n}\n.bk-subnav__item, .bk-tab { flex: none; white-space: nowrap; }\n.bk-subnav__item:is([aria-current=\"page\"], .bk-subnav__item--active)::after,\n.bk-tab:is([aria-selected=\"true\"], .bk-tab--active)::after {\n  content: \"\";\n  position: absolute;\n  inset: auto .75rem -.375rem;\n  block-size: 3px;\n  background: var(--bk-pink);\n  border-radius: var(--bk-pill);\n}\n\n/* 04. Kartu, statistik, bagian pengaturan dan tindakan permanen */\n.bk-card, .bk-stat, .bk-empty {\n  min-inline-size: 0;\n  background: var(--bk-surface);\n  border: 1px solid var(--bk-line);\n  border-radius: var(--bk-radius-lg);\n  box-shadow: var(--bk-shadow);\n}\n.bk-card__header, .bk-card__body, .bk-card__footer, .bk-stat, .bk-card--stat { padding: var(--bk-inset); }\n.bk-card__header { border-block-end: 1px solid var(--bk-line); }\n.bk-card__title { font-size: var(--bk-lg); font-weight: var(--bk-bold); color: var(--bk-navy); }\n.bk-card__footer {\n  border-block-start: 1px solid var(--bk-line);\n  border-radius: 0 0 var(--bk-radius-lg) var(--bk-radius-lg);\n  background: var(--bk-canvas);\n}\n.bk-stat__label { font-size: var(--bk-sm); color: var(--bk-muted); }\n.bk-stat__value {\n  display: block;\n  margin-block: var(--bk-space-1);\n  font-size: var(--bk-title);\n  font-weight: var(--bk-bold);\n  color: var(--bk-navy);\n  font-variant-numeric: tabular-nums;\n}\n.bk-settings-section, .bk-card--section {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);\n  gap: var(--bk-inset);\n  padding: var(--bk-inset);\n}\n.bk-settings-section + .bk-settings-section { border-block-start: 1px solid var(--bk-line); }\n.bk-card--danger, .bk-danger-zone {\n  border: 1px solid #e5a5ad;\n  background: var(--bk-danger-bg);\n  border-radius: var(--bk-radius-lg);\n}\n.bk-danger-zone { padding: var(--bk-inset); }\n:is(.bk-card--danger, .bk-danger-zone) :is(h2, h3, .bk-card__title) { color: var(--bk-danger); }\n.bk-empty {\n  display: grid;\n  justify-items: center;\n  gap: var(--bk-space-3);\n  padding: var(--bk-space-10) var(--bk-inset);\n  border-style: dashed;\n  color: var(--bk-muted);\n  text-align: center;\n}\n.bk-empty > p { max-inline-size: 48ch; }\n\n/* 05. Formulir, validasi dan bilah simpan */\n.bk-form, .bk-form--stacked, .bk-field {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr);\n  gap: var(--bk-space-5);\n  align-content: start;\n}\n.bk-form--two-column {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  align-items: start;\n}\n.bk-field { gap: .375rem; min-inline-size: 0; }\n.bk-field--full, .bk-form > .bk-save-bar { grid-column: 1 / -1; }\n.bk-label { display: block; font-weight: 600; color: var(--bk-navy); font-size: var(--bk-sm); }\n.bk-help, .bk-error, .bk-success { font-size: var(--bk-sm); line-height: 1.45; }\n.bk-help { color: var(--bk-muted); }\n.bk-error { color: var(--bk-danger); }\n.bk-success { color: var(--bk-success); }\n\n/* .bk-input untuk teks, email, kata sandi, angka, URL, pencarian dan waktu. */\n.bk-input, .bk-textarea, .bk-select {\n  display: block;\n  min-inline-size: 0;\n  inline-size: 100%;\n  min-block-size: var(--bk-control);\n  padding: .625rem var(--bk-space-3);\n  border: 1px solid var(--bk-border);\n  border-radius: var(--bk-radius);\n  background: var(--bk-surface);\n  color: var(--bk-text);\n  font-size: var(--bk-base);\n  line-height: 1.4;\n  transition: var(--bk-transition);\n}\n.bk-textarea { min-block-size: 7rem; resize: vertical; }\n.bk-select { cursor: pointer; }\n:is(.bk-input, .bk-textarea)::placeholder { color: var(--bk-muted); opacity: 1; }\n:is(.bk-input, .bk-textarea, .bk-select):hover { border-color: var(--bk-navy-500); }\n:is(.bk-input, .bk-textarea, .bk-select):focus {\n  border-color: var(--bk-focus);\n  outline: 3px solid var(--bk-focus);\n  outline-offset: 2px;\n}\n:is(.bk-input, .bk-textarea)[readonly] { background: var(--bk-navy-50); cursor: text; }\n.bk-field--success :is(.bk-input, .bk-textarea, .bk-select), .bk-input--success {\n  border-color: var(--bk-success);\n  box-shadow: inset 3px 0 var(--bk-success);\n}\n.bk-field--error :is(.bk-input, .bk-textarea, .bk-select),\n:is(.bk-input, .bk-textarea, .bk-select):is([aria-invalid=\"true\"], :user-invalid, .bk-input--error) {\n  border-color: var(--bk-danger);\n  box-shadow: inset 3px 0 var(--bk-danger);\n}\n.bk-settings :is(.bk-input, .bk-textarea, .bk-select):disabled {\n  background: var(--bk-navy-100);\n  color: var(--bk-muted);\n  border-color: var(--bk-line);\n  box-shadow: none;\n  cursor: not-allowed;\n  opacity: 1;\n}\n.bk-input-group {\n  display: flex;\n  align-items: stretch;\n  min-inline-size: 0;\n  gap: var(--bk-space-2);\n}\n.bk-input-group > :is(.bk-input, .bk-select) { flex: 1 1 0; }\n.bk-input-group__addon {\n  display: inline-flex;\n  align-items: center;\n  padding-inline: var(--bk-space-3);\n  background: var(--bk-navy-50);\n  color: var(--bk-muted);\n  border-radius: var(--bk-radius);\n  font-size: var(--bk-sm);\n}\n\n/* Kelas pada label membungkus input asli, agar seluruh label bisa ditekan.\n   Sakelar memakai input[type=checkbox] diikuti span.bk-switch__track. */\n.bk-checkbox, .bk-radio, .bk-switch {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  gap: .625rem;\n  min-block-size: var(--bk-target);\n  min-inline-size: var(--bk-target);\n  cursor: pointer;\n  font-size: var(--bk-sm);\n  border-radius: var(--bk-radius-sm);\n}\n:is(.bk-checkbox, .bk-radio) > input {\n  flex: none;\n  inline-size: 1.25rem;\n  block-size: 1.25rem;\n  accent-color: var(--bk-pink-600);\n  cursor: inherit;\n  padding: 0;\n}\n.bk-switch > input {\n  position: absolute;\n  inset-inline-start: 0;\n  inline-size: 2.75rem;\n  block-size: var(--bk-target);\n  opacity: 0;\n  cursor: inherit;\n}\n.bk-switch__track {\n  flex: none;\n  inline-size: 2.75rem;\n  block-size: 1.5rem;\n  padding: 3px;\n  border-radius: var(--bk-pill);\n  background: var(--bk-muted);\n  transition: var(--bk-transition);\n  pointer-events: none;\n}\n.bk-switch__track::before {\n  content: \"\";\n  display: block;\n  block-size: 100%;\n  aspect-ratio: 1;\n  background: var(--bk-surface);\n  border-radius: 50%;\n  transition: transform var(--bk-fast) var(--bk-ease);\n}\n.bk-switch > input:checked + .bk-switch__track { background: var(--bk-pink-600); }\n.bk-switch > input:checked + .bk-switch__track::before { transform: translateX(1.25rem); }\n.bk-switch > input:focus-visible + .bk-switch__track { outline: 3px solid var(--bk-focus); outline-offset: 3px; }\n:is(.bk-checkbox, .bk-radio, .bk-switch):has(> input:disabled) { color: var(--bk-muted); cursor: not-allowed; }\n.bk-switch > input:disabled + .bk-switch__track { background: var(--bk-border); }\n.bk-save-bar {\n  position: sticky;\n  inset-block-end: 0;\n  z-index: var(--bk-z-sticky);\n  justify-content: flex-end;\n  padding: var(--bk-space-3) var(--bk-inset);\n  padding-block-end: calc(var(--bk-space-3) + env(safe-area-inset-bottom, 0px));\n  border: 1px solid var(--bk-line);\n  border-radius: var(--bk-radius);\n  background: var(--bk-surface);\n  box-shadow: 0 -6px 22px #1c2c500d;\n}\n\n/* 06. Tombol. Gunakan disabled saat memproses dan pertahankan nama tombol. */\n.bk-btn, .bk-icon-btn {\n  --bk-btn-bg: var(--bk-surface);\n  --bk-btn-fg: var(--bk-navy);\n  --bk-btn-hover: var(--bk-navy-50);\n  --bk-btn-line: var(--bk-border);\n  --bk-btn-size: var(--bk-control);\n}\n.bk-settings :is(.bk-btn, .bk-icon-btn) {\n  position: relative;\n  display: inline-flex;\n  justify-content: center;\n  align-items: center;\n  gap: var(--bk-space-2);\n  min-inline-size: var(--bk-target);\n  min-block-size: var(--bk-btn-size);\n  max-inline-size: 100%;\n  margin: 0;\n  padding: var(--bk-space-2) var(--bk-btn-pad, 1rem);\n  color: var(--bk-btn-fg);\n  background: var(--bk-btn-bg);\n  border: 1px solid var(--bk-btn-line);\n  border-radius: var(--bk-radius);\n  font: 650 var(--bk-btn-font, var(--bk-sm))/1.35 var(--bk-font);\n  text-decoration: var(--bk-btn-decoration, none);\n  text-align: center;\n  cursor: pointer;\n  transition: var(--bk-transition);\n}\n.bk-btn--primary {\n  /* Pink merek dipertahankan pada indikator. Warna ini menjaga kontras teks putih. */\n  --bk-btn-bg: var(--bk-pink-600);\n  --bk-btn-hover: var(--bk-pink-700);\n  --bk-btn-fg: white;\n  --bk-btn-line: transparent;\n}\n.bk-btn--navy {\n  --bk-btn-bg: var(--bk-navy);\n  --bk-btn-hover: var(--bk-navy-900);\n  --bk-btn-fg: white;\n  --bk-btn-line: transparent;\n}\n.bk-btn--outline, .bk-btn--secondary { --bk-btn-line: var(--bk-border); --bk-btn-bg: var(--bk-surface); }\n.bk-btn--ghost, .bk-btn--link { --bk-btn-bg: transparent; --bk-btn-line: transparent; }\n.bk-btn--danger {\n  --bk-btn-bg: var(--bk-danger);\n  --bk-btn-hover: #89192a;\n  --bk-btn-fg: white;\n  --bk-btn-line: transparent;\n}\n.bk-btn--link {\n  --bk-btn-fg: var(--bk-pink-700);\n  --bk-btn-decoration: underline;\n  --bk-btn-hover: var(--bk-pink-50);\n  --bk-btn-pad: .375rem;\n  text-underline-offset: .2em;\n}\n.bk-btn--sm { --bk-btn-size: var(--bk-target); --bk-btn-pad: .75rem; --bk-btn-font: .8125rem; }\n.bk-btn--md { --bk-btn-size: var(--bk-control); }\n.bk-btn--lg { --bk-btn-size: max(48px, 3.125rem); --bk-btn-pad: 1.5rem; --bk-btn-font: var(--bk-base); }\n.bk-icon-btn, .bk-btn--icon { --bk-btn-pad: 0px; inline-size: var(--bk-btn-size); flex: none; }\n.bk-settings :is(.bk-btn, .bk-icon-btn):hover { background: var(--bk-btn-hover); }\n.bk-settings :is(.bk-btn, .bk-icon-btn):is(:disabled, [aria-disabled=\"true\"]) {\n  color: var(--bk-muted);\n  background: var(--bk-navy-100);\n  border-color: var(--bk-line);\n  cursor: not-allowed;\n}\n.bk-settings :is(.bk-btn, .bk-icon-btn):is(.bk-btn--loading, [aria-busy=\"true\"]) { cursor: progress; }\n:is(.bk-btn, .bk-icon-btn):is(.bk-btn--loading, [aria-busy=\"true\"])::before {\n  content: \"\";\n  inline-size: 1em;\n  block-size: 1em;\n  flex: none;\n  border: 2px solid currentColor;\n  border-inline-end-color: transparent;\n  border-radius: 50%;\n  animation: bk-spin .8s linear infinite;\n}\n:is(.bk-btn--icon, .bk-icon-btn):is(.bk-btn--loading, [aria-busy=\"true\"]) > :is(svg, .bk-icon) { display: none; }\n@keyframes bk-spin { to { transform: rotate(1turn); } }\n.bk-btn-group, .bk-row-actions, .bk-pagination__pages {\n  display: flex;\n  flex-wrap: wrap;\n  gap: var(--bk-space-2);\n  align-items: center;\n}\n\n/* 07. Tabel dan navigasi halaman. Beri pembungkus tabindex=\"0\" dan nama aksesibel. */\n.bk-table-wrap {\n  min-inline-size: 0;\n  max-inline-size: 100%;\n  overflow-x: auto;\n  overscroll-behavior-inline: contain;\n  border: 1px solid var(--bk-line);\n  border-radius: var(--bk-radius);\n  background: var(--bk-surface);\n}\n.bk-table {\n  inline-size: 100%;\n  min-inline-size: 38rem;\n  border-collapse: collapse;\n  text-align: start;\n  font-size: var(--bk-sm);\n  font-variant-numeric: tabular-nums;\n}\n.bk-table :is(th, td) { padding: var(--bk-space-3) var(--bk-space-4); text-align: start; vertical-align: middle; }\n.bk-table thead th {\n  background: var(--bk-navy-50);\n  color: var(--bk-muted);\n  font-size: .8125rem;\n  font-weight: var(--bk-bold);\n}\n.bk-table tbody tr { border-block-start: 1px solid var(--bk-line); transition: var(--bk-transition); }\n.bk-table tbody tr:is(:hover, :focus-within) { background: var(--bk-canvas); }\n.bk-user { display: flex; align-items: center; gap: var(--bk-space-3); min-inline-size: 10rem; }\n.bk-row-actions { justify-content: flex-end; flex-wrap: nowrap; }\n.bk-pagination { padding-block: var(--bk-space-4); color: var(--bk-muted); font-size: var(--bk-sm); }\n.bk-pagination [aria-current=\"page\"] {\n  --bk-btn-bg: var(--bk-navy);\n  --bk-btn-hover: var(--bk-navy-700);\n  --bk-btn-fg: white;\n}\n\n/* 08. Umpan balik, status, lapisan dan komponen pendukung */\n.bk-badge, .bk-pill, .bk-alert, .bk-toast {\n  --bk-tone: var(--bk-navy);\n  --bk-tint: var(--bk-navy-50);\n  background: var(--bk-tint);\n  color: var(--bk-tone);\n}\n.bk-badge--success, .bk-pill--success, .bk-alert--success, .bk-toast--success {\n  --bk-tone: var(--bk-success);\n  --bk-tint: var(--bk-success-bg);\n}\n.bk-badge--warning, .bk-pill--warning, .bk-alert--warning, .bk-toast--warning {\n  --bk-tone: var(--bk-warning);\n  --bk-tint: var(--bk-warning-bg);\n}\n.bk-badge--danger, .bk-pill--danger, .bk-alert--danger, .bk-toast--danger {\n  --bk-tone: var(--bk-danger);\n  --bk-tint: var(--bk-danger-bg);\n}\n.bk-badge--info, .bk-pill--info, .bk-alert--info, .bk-toast--info {\n  --bk-tone: var(--bk-info);\n  --bk-tint: var(--bk-info-bg);\n}\n.bk-badge, .bk-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: .375rem;\n  padding: .25rem .625rem;\n  border-radius: var(--bk-pill);\n  font-size: var(--bk-xs);\n  font-weight: var(--bk-bold);\n}\n.bk-pill::before { content: \"\"; inline-size: .5rem; block-size: .5rem; border-radius: 50%; background: currentColor; }\n.bk-alert, .bk-toast {\n  display: flex;\n  align-items: center;\n  gap: var(--bk-space-3);\n  border-inline-start: 4px solid var(--bk-tone);\n  padding: var(--bk-space-4);\n  border-radius: var(--bk-radius);\n  font-size: var(--bk-sm);\n}\n.bk-toast-region {\n  position: fixed;\n  z-index: var(--bk-z-toast);\n  inset-block-end: calc(1rem + env(safe-area-inset-bottom, 0px));\n  inset-inline-end: var(--bk-space-4);\n  display: grid;\n  gap: var(--bk-space-2);\n  inline-size: min(24rem, 100% - 2rem);\n  pointer-events: none;\n}\n.bk-toast { pointer-events: auto; box-shadow: var(--bk-raised); }\n\n/* Gunakan dialog.bk-modal dengan showModal() agar fokus tetap di dalam dialog. */\n.bk-modal {\n  z-index: var(--bk-z-modal);\n  inline-size: min(var(--bk-dialog-width), 100% - 2rem);\n  max-block-size: 90vh;\n  max-block-size: 90dvh;\n  margin: auto;\n  padding: 0;\n  color: var(--bk-text);\n  background: var(--bk-surface);\n  border: 0;\n  border-radius: var(--bk-radius-lg);\n  box-shadow: var(--bk-raised);\n  overflow: auto;\n  overscroll-behavior: contain;\n}\n.bk-modal::backdrop { background: var(--bk-scrim); }\n.bk-modal__header, .bk-modal__body, .bk-modal__footer { padding: var(--bk-inset); }\n.bk-modal__header { border-block-end: 1px solid var(--bk-line); }\n.bk-modal__footer { border-block-start: 1px solid var(--bk-line); justify-content: flex-end; }\n.bk-dropdown { position: relative; display: inline-block; }\n.bk-dropdown__menu {\n  display: none;\n  position: absolute;\n  z-index: var(--bk-z-menu);\n  inset-block-start: calc(100% + .375rem);\n  inset-inline-end: 0;\n  inline-size: min(15rem, 100vw - 2rem);\n  max-block-size: min(20rem, 60vh);\n  overflow: auto;\n  padding: .5rem;\n  background: var(--bk-surface);\n  border: 1px solid var(--bk-line);\n  border-radius: var(--bk-radius);\n  box-shadow: var(--bk-raised);\n}\n.bk-dropdown--start > .bk-dropdown__menu { inset-inline: 0 auto; }\n.bk-dropdown:is([open], .bk-dropdown--open) > .bk-dropdown__menu,\n.bk-dropdown > [aria-expanded=\"true\"] + .bk-dropdown__menu { display: grid; }\n.bk-settings .bk-dropdown__item {\n  display: flex;\n  align-items: center;\n  gap: var(--bk-space-2);\n  padding: .5rem .75rem;\n  min-block-size: var(--bk-target);\n  color: var(--bk-text);\n  font-size: var(--bk-sm);\n  text-decoration: none;\n  border: 0;\n  border-radius: var(--bk-radius-sm);\n  background: transparent;\n  cursor: pointer;\n}\n.bk-settings .bk-dropdown__item:hover { background-color: var(--bk-navy-50); }\n.bk-breadcrumb {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: var(--bk-space-2);\n  color: var(--bk-muted);\n  font-size: var(--bk-sm);\n  list-style: none;\n  padding: 0;\n}\n.bk-breadcrumb a {\n  display: inline-flex;\n  align-items: center;\n  min-block-size: var(--bk-target);\n  min-inline-size: var(--bk-target);\n}\n.bk-breadcrumb [aria-current=\"page\"] { color: var(--bk-navy); font-weight: 600; }\n.bk-avatar {\n  display: inline-grid;\n  place-items: center;\n  flex: none;\n  inline-size: var(--bk-avatar-size, 2.5rem);\n  aspect-ratio: 1;\n  overflow: hidden;\n  border-radius: 50%;\n  background: var(--bk-navy-100);\n  color: var(--bk-navy);\n  font-weight: var(--bk-bold);\n  object-fit: cover;\n}\n.bk-avatar img { inline-size: 100%; block-size: 100%; object-fit: cover; }\n.bk-avatar--sm { --bk-avatar-size: 2rem; font-size: var(--bk-xs); }\n.bk-avatar--lg { --bk-avatar-size: 4rem; font-size: 1.375rem; }\n\n/* Kuota memakai progress.bk-progress dengan value dan max dari data akun. */\n.bk-quota { display: grid; gap: var(--bk-space-2); font-size: var(--bk-sm); }\n.bk-progress {\n  --bk-fill: var(--bk-navy);\n  display: block;\n  appearance: none;\n  inline-size: 100%;\n  block-size: .625rem;\n  overflow: hidden;\n  border: 0;\n  border-radius: var(--bk-pill);\n  background: var(--bk-navy-100);\n  accent-color: var(--bk-fill);\n}\n.bk-progress--warning { --bk-fill: var(--bk-warning); }\n.bk-progress--danger { --bk-fill: var(--bk-danger); }\n.bk-progress::-webkit-progress-bar { background: var(--bk-navy-100); }\n.bk-progress::-webkit-progress-value { background: var(--bk-fill); border-radius: var(--bk-pill); }\n.bk-progress::-moz-progress-bar { background: var(--bk-fill); border-radius: var(--bk-pill); }\n.bk-skeleton {\n  display: block;\n  min-block-size: 1em;\n  border-radius: var(--bk-radius-sm);\n  background: linear-gradient(100deg, var(--bk-navy-100) 35%, var(--bk-canvas), var(--bk-navy-100) 65%);\n  background-size: 250% 100%;\n  animation: bk-shimmer 1.6s ease-in-out infinite;\n}\n@keyframes bk-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }\n.bk-divider { margin-block: var(--bk-space-5); border: 0; border-block-start: 1px solid var(--bk-line); }\n\n/* 09. Penyesuaian khusus HTML page() dan settingsNav di worker/src/index.js.\n   Kenali submenu atau kedua tampilan API key. Jangan menargetkan semua main.\n   Tanpa tombol menu dan ikon, tautan lama tetap terbaca di setiap ukuran. */\nbody > main:not([class]):where(\n  :has(> nav > p > a[href=\"/dashboard/settings\"]),\n  :has(> h1 + form[method=\"post\"] > label > input[name=\"name\"]),\n  :has(> p:last-child > a[href=\"/dashboard/api-key\"])\n) {\n  max-width: 68rem;\n  margin: var(--bk-gutter) auto;\n  padding: var(--bk-gutter);\n  font: var(--bk-base)/var(--bk-leading) var(--bk-font);\n  color: var(--bk-text);\n  overflow-wrap: anywhere;\n  box-shadow: var(--bk-shadow);\n  display: flow-root;\n\n  & > p:first-child {\n    margin: 0 0 1rem;\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: .625rem;\n    color: var(--bk-border);\n    border-bottom: 1px solid var(--bk-line);\n    padding-bottom: .875rem;\n  }\n  & a {\n    display: inline-flex;\n    align-items: center;\n    min-height: var(--bk-target);\n    min-width: var(--bk-target);\n    color: var(--bk-pink-700);\n    text-underline-offset: .2em;\n  }\n  & > p:first-child a:first-child {\n    font-size: 1.2rem;\n    letter-spacing: -.04em;\n    color: var(--bk-navy);\n    text-decoration: none;\n  }\n  & h1 { color: var(--bk-navy); font-size: var(--bk-title); margin-bottom: var(--bk-space-6); }\n  & h2 {\n    margin: 1.5rem 0 .75rem;\n    padding-top: 1.25rem;\n    border-top: 1px solid var(--bk-line);\n    color: var(--bk-navy);\n    font-size: var(--bk-lg);\n    line-height: var(--bk-tight);\n  }\n  & form > h2:first-child, & nav + h2 { border: 0; padding-top: 0; margin-top: 0; }\n  & nav {\n    display: grid;\n    grid-template-columns: repeat(3, minmax(0, 1fr));\n    gap: 1rem;\n    padding: .875rem;\n    background: var(--bk-canvas);\n    border-radius: var(--bk-radius-lg);\n  }\n  & nav p { margin: 0; }\n  & nav br, & form:has(input[name=\"mode\"]) br { display: none; }\n  & nav b {\n    display: block;\n    padding: .5rem .625rem;\n    font-size: var(--bk-xs);\n    text-transform: uppercase;\n    letter-spacing: .07em;\n    color: var(--bk-muted);\n  }\n  & nav a {\n    display: flex;\n    padding: .5rem .625rem;\n    border-radius: var(--bk-radius-sm);\n    color: var(--bk-navy);\n    font-size: var(--bk-sm);\n    font-weight: 600;\n  }\n  & nav a:is(:hover, [aria-current=\"page\"]),\n  &:has(> form input[name=\"mode\"]) nav a[href=\"/dashboard/settings\"] {\n    background: var(--bk-pink-50);\n    box-shadow: inset 3px 0 var(--bk-pink);\n    color: var(--bk-pink-700);\n  }\n  & label {\n    display: inline-flex;\n    vertical-align: middle;\n    flex-direction: column;\n    gap: .375rem;\n    max-width: 100%;\n    margin: .25rem .5rem .25rem 0;\n    color: var(--bk-navy);\n    font-size: var(--bk-sm);\n    font-weight: 600;\n  }\n  & label:has(> input:not([type])) { width: min(100%, 22rem); }\n  & label:has(> input[type=\"time\"]) { min-width: min(8rem, 100%); }\n  & label:has(> input:is([type=\"checkbox\"], [type=\"radio\"])) {\n    flex-direction: row;\n    align-items: center;\n    gap: .625rem;\n    min-height: var(--bk-target);\n    padding: .375rem .625rem;\n    margin-block: .125rem;\n    border-radius: var(--bk-radius-sm);\n    background: var(--bk-canvas);\n    font-weight: var(--bk-medium);\n    cursor: pointer;\n  }\n  & label:has(input:checked) { color: var(--bk-pink-700); background: var(--bk-pink-50); }\n  & input:is([type=\"checkbox\"], [type=\"radio\"]) {\n    margin: 0;\n    padding: 0;\n    width: 1.2rem;\n    height: 1.2rem;\n    flex: none;\n    accent-color: var(--bk-pink-600);\n    cursor: inherit;\n  }\n  & input:not([type=\"checkbox\"], [type=\"radio\"]), & select {\n    min-width: 0;\n    max-width: 100%;\n    width: 100%;\n    min-height: var(--bk-control);\n    margin: 0;\n    border-color: var(--bk-border);\n    font: 400 1rem/1.4 var(--bk-font);\n  }\n  & input[readonly] { background: var(--bk-navy-50); }\n  & button {\n    min-height: var(--bk-control);\n    min-width: var(--bk-target);\n    max-width: 100%;\n    background: var(--bk-pink-600);\n    color: white;\n    transition: var(--bk-transition);\n  }\n  & button:hover { background: var(--bk-pink-700); }\n  & button[type=\"button\"] { background: var(--bk-surface); color: var(--bk-navy); border-color: var(--bk-border); }\n  & button[type=\"button\"]:hover { background: var(--bk-navy-50); }\n  & form:has(input[name=\"mode\"]) > p:last-child {\n    position: sticky;\n    bottom: 0;\n    padding: .625rem 0 calc(.625rem + env(safe-area-inset-bottom, 0px));\n    box-shadow: 0 -8px 16px #1c2c5008;\n    text-align: end;\n    background: var(--bk-surface);\n    border-top: 1px solid var(--bk-line);\n  }\n  & > form:has(input[name=\"mode\"]) + h2 { color: var(--bk-danger); border-color: #e5a5ad; }\n  & > form:has(input[name=\"mode\"]) ~ button:last-child {\n    color: var(--bk-danger);\n    background: var(--bk-danger-bg);\n    border-color: currentColor;\n  }\n  & :focus-visible { outline: 3px solid var(--bk-focus); outline-offset: 2px; }\n  & :is(a, input, select, button) { scroll-margin-block: 1rem 6rem; }\n  @media (prefers-reduced-motion: reduce) {\n    & button { transition: none; }\n  }\n  & code { overflow-wrap: anywhere; }\n\n  @media (min-width: 62rem) {\n    & > nav {\n      float: left;\n      position: sticky;\n      top: 1rem;\n      width: 14rem;\n      max-height: calc(100vh - 2rem);\n      overflow-y: auto;\n      grid-template-columns: minmax(0, 1fr);\n    }\n    & > nav ~ * { margin-inline-start: 16rem; }\n    & > nav ~ :is(label, button) {\n      display: flex;\n      align-items: center;\n      width: fit-content;\n      max-width: calc(100% - 16rem);\n    }\n  }\n  @media (max-width: 40rem) {\n    margin: .5rem;\n    & nav { grid-template-columns: minmax(0, 1fr); gap: .375rem; padding: .5rem; }\n    & nav p { display: flex; align-items: center; flex-wrap: wrap; }\n    & nav b { width: 100%; padding-block: .125rem; }\n    & nav a { padding-inline: .5rem; }\n    & form > label:not(:has(input:is([type=\"radio\"], [type=\"checkbox\"], [type=\"time\"]))) {\n      display: flex;\n      width: 100%;\n    }\n  }\n}\n\n/* 10. Utilitas tata letak, spasi dan teks */\n.bk-flex, .bk-row { display: flex; }\n.bk-row { align-items: center; gap: var(--bk-space-3); flex-wrap: wrap; }\n.bk-wrap { flex-wrap: wrap; }\n.bk-grow { flex: 1 1 auto; min-inline-size: 0; }\n.bk-items-center { align-items: center; }\n.bk-between { justify-content: space-between; }\n.bk-end { justify-content: flex-end; }\n.bk-stack, .bk-grid { display: grid; gap: var(--bk-space-4); grid-template-columns: minmax(0, 1fr); }\n.bk-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }\n.bk-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n.bk-gap-2 { gap: var(--bk-space-2); }\n.bk-gap-4 { gap: var(--bk-space-4); }\n.bk-gap-6 { gap: var(--bk-space-6); }\n.bk-m-0 { margin: 0; }\n.bk-mt-2 { margin-block-start: var(--bk-space-2); }\n.bk-mt-4 { margin-block-start: var(--bk-space-4); }\n.bk-mb-4 { margin-block-end: var(--bk-space-4); }\n.bk-ms-auto { margin-inline-start: auto; }\n.bk-p-0 { padding: 0; }\n.bk-p-4 { padding: var(--bk-space-4); }\n.bk-p-6 { padding: var(--bk-space-6); }\n.bk-text-sm { font-size: var(--bk-sm); }\n.bk-text-muted { color: var(--bk-muted); }\n.bk-text-danger { color: var(--bk-danger); }\n.bk-text-success { color: var(--bk-success); }\n.bk-text-bold { font-weight: var(--bk-bold); }\n.bk-text-center { text-align: center; }\n.bk-text-end { text-align: end; }\n.bk-truncate { min-inline-size: 0; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }\n.bk-visually-hidden:not(:focus):not(:active) {\n  position: absolute;\n  inline-size: 1px;\n  block-size: 1px;\n  padding: 0;\n  margin: -1px;\n  overflow: hidden;\n  clip-path: inset(50%);\n  white-space: nowrap;\n  border: 0;\n}\n\n/* 11. Tablet. Sisakan ikon dan pertahankan teks bagi pembaca layar. */\n@media (min-width: 48rem) {\n  .bk-show-mobile, .bk-settings .bk-sidebar__close { display: none !important; }\n}\n@media (48rem <= width < 64rem) {\n  .bk-hide-tablet { display: none !important; }\n  .bk-shell { grid-template-columns: var(--bk-rail-width) minmax(0, 1fr); }\n  .bk-sidebar { padding-inline: .625rem; }\n  .bk-settings .bk-sidebar :is(.bk-sidebar__brand, .bk-sidebar__item, .bk-sidebar__account) {\n    padding-inline: 0;\n    justify-content: center;\n  }\n  .bk-sidebar :is(.bk-sidebar__text, .bk-sidebar__label) {\n    position: absolute;\n    inline-size: 1px;\n    block-size: 1px;\n    padding: 0;\n    overflow: hidden;\n    clip-path: inset(50%);\n    white-space: nowrap;\n  }\n  .bk-sidebar__group + .bk-sidebar__group { border-block-start: 1px solid var(--bk-line); padding-top: .75rem; }\n}\n@media (min-width: 64rem) {\n  .bk-hide-desktop { display: none !important; }\n}\n@media (width < 64rem) {\n  .bk-show-desktop { display: none !important; }\n  .bk-settings-section, .bk-card--section { grid-template-columns: minmax(0, 1fr); }\n}\n\n/* Ponsel. Sinkronkan .bk-shell--menu-open dengan aria-expanded pada pemicu.\n   Saat terbuka, kelola fokus, inert pada konten belakang dan tombol Escape di aplikasi. */\n@media (width < 48rem) {\n  .bk-hide-mobile { display: none !important; }\n  .bk-shell { display: block; }\n  .bk-topbar {\n    position: sticky;\n    inset-block-start: 0;\n    z-index: var(--bk-z-menu);\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    padding: .5rem var(--bk-gutter);\n    background: var(--bk-surface);\n    border-block-end: 1px solid var(--bk-line);\n  }\n  .bk-sidebar {\n    position: fixed;\n    inset: 0 auto 0 0;\n    z-index: var(--bk-z-sidebar);\n    inline-size: min(20rem, 88vw);\n    padding-block-end: calc(1rem + env(safe-area-inset-bottom, 0px));\n    visibility: hidden;\n    transform: translateX(-100%);\n    transition: transform var(--bk-slide) var(--bk-ease), visibility 0s var(--bk-slide);\n  }\n  .bk-sidebar__close { display: inline-flex; align-self: flex-end; }\n  .bk-shell--menu-open .bk-sidebar {\n    visibility: visible;\n    transform: translateX(0);\n    transition-delay: 0s;\n    box-shadow: var(--bk-raised);\n  }\n  .bk-shell--menu-open .bk-backdrop {\n    display: block;\n    position: fixed;\n    inset: 0;\n    z-index: var(--bk-z-scrim);\n    background: var(--bk-scrim);\n  }\n  body:has(.bk-shell--menu-open) { overflow: hidden; }\n  .bk-form--two-column, .bk-grid--2 { grid-template-columns: minmax(0, 1fr); }\n  .bk-page-header, .bk-card__header { align-items: flex-start; }\n  .bk-save-bar { border-radius: var(--bk-radius) var(--bk-radius) 0 0; }\n  .bk-save-bar > .bk-btn { flex: 1 1 auto; }\n}\n@media (width < 30rem) {\n  .bk-input-group { flex-wrap: wrap; }\n  .bk-input-group > :is(.bk-input, .bk-select) { flex-basis: 9rem; }\n  .bk-input-group__addon { min-block-size: var(--bk-target); }\n}\n\n/* 12. Aksesibilitas gerak dan warna kontras tinggi */\n@media (prefers-reduced-motion: reduce) {\n  .bk-settings, .bk-settings *, .bk-settings *::before, .bk-settings *::after {\n    animation: none !important;\n    transition: none !important;\n    scroll-behavior: auto !important;\n  }\n}\n@media (forced-colors: active) {\n  .bk-settings :focus-visible, .bk-switch > input:focus-visible + .bk-switch__track { outline-color: Highlight; }\n  .bk-sidebar__item[aria-current=\"page\"], .bk-subnav__item[aria-current=\"page\"], .bk-tab[aria-selected=\"true\"] {\n    outline: 2px solid Highlight;\n    outline-offset: -2px;\n  }\n  .bk-switch__track { forced-color-adjust: none; background: ButtonText; }\n  .bk-switch__track::before { background: ButtonFace; }\n  .bk-switch > input:checked + .bk-switch__track { background: Highlight; }\n  .bk-progress { appearance: auto; }\n}\n";
const page = (title, body) => new Response(
  legacyDocument(title, body),
  { headers: { 'content-type': 'text/html; charset=utf-8' } },
);


const DOC_PAGES = {
  '': ['Pengenalan','BeresKonten adalah tempat mengurus konten TikTok, Instagram, Threads, dan Fanspage dari satu dashboard: tulis sekali, terbitkan atau jadwalkan, lalu pantau hasilnya. Tagline kami sederhana: konten tayang, urusan beres. Ada tiga tipe akun — Creator untuk kreator affiliate dan freelancer, Bisnis untuk UMKM dan brand, Developer untuk yang mau memakai REST API. **Status: Sudah jalan** untuk TikTok dan dashboard; Instagram, Threads, dan Fanspage adapter-nya siap dan koneksi akunnya menyusul.'],
  'mulai': ['Mulai cepat','Buka dashboard, pilih mode akunmu, lalu hubungkan TikTok lewat halaman resmi TikTok — BeresKonten tidak pernah meminta kata sandimu. Setelah tersambung, buat post pertama: tulis caption, pilih foto, lalu terbitkan sekarang atau jadwalkan dalam WIB. Antrean akan menunjukkan statusnya: terjadwal, terbit, draf, atau gagal beserta alasannya. **Status: Sudah jalan.**'],
  'paket': guide.paket.slice(0,2),
  'buat-post': ['Buat post','Tulis caption sekali, pilih akun tujuan, dan atur versi per akun bila perlu — misalnya caption TikTok berbeda dari caption Fanspage. Kamu bisa menerbitkan sekarang, menjadwalkan untuk nanti, atau menyimpannya sebagai draf. Untuk TikTok, privasi dipilih sendiri olehmu sebelum post dikirim. **Status: Sudah jalan** untuk TikTok; multi-akun Meta menyusul.'],
  'kalender': ['Kalender','Kalender menampilkan semua post terjadwal dan yang sudah terbit dalam tampilan bulan dan minggu. Dari sini jadwal bisa dipindahkan, dibatalkan, atau dicoba ulang kalau gagal. Tujuannya supaya rencana konten seminggu kelihatan dalam sekali lihat. **Status: Sedang dibangun** — antrean jadwal sudah jalan, tampilan kalender geser belum.'],
  'ide': ['Ide','Papan ide adalah tempat menampung gagasan konten sebelum jadi post, diatur per kolom seperti Ide, Draf, dan Siap. Ide yang matang bisa langsung dijadikan post tanpa mengetik ulang. Cocok buat kreator yang idenya datang kapan saja. **Status: Sedang dibangun.**'],
  'media': ['Media','Pustaka media menyimpan foto dan video yang sering dipakai ulang, lengkap dengan keterangan alt text. File yang sudah ada bisa dipilih lagi saat membuat post, tidak perlu unggah berulang. **Status: Sedang dibangun** — saat ini foto post memakai URL publik.'],
  'link': ['Link pendek','Link pendek untuk bio, DM, dan caption, lengkap dengan jumlah klik dan sumber pengunjungnya. Berguna buat kreator affiliate yang mau tahu link mana yang benar-benar menghasilkan klik. **Status: Sedang dibangun.**'],
  'komentar': ['Komentar','Inbox komentar mengumpulkan komentar dari akun-akunmu dalam satu daftar, jadi tidak perlu membuka tiap aplikasi satu per satu. Balasan bisa ditulis langsung dari dashboard. **Status: Sedang dibangun** — izin komentar TikTok memerlukan jalur API bisnis terpisah.'],
  'feed': ['Feed','Feed membantu menemukan percakapan publik yang membicarakan brand atau produkmu, lalu membalasnya dengan aman dari satu tempat. Berguna untuk memantau omongan orang dan ikut nimbrung di momen yang tepat. **Status: Sedang dibangun.**'],
  'inbox': ['Inbox DM','Inbox DM untuk membaca dan membalas pesan pelanggan Instagram dan Messenger Fanspage dari dashboard BeresKonten. Percakapan yang selesai bisa ditandai beres supaya tidak menumpuk. **Status: Sedang dibangun**, mengikuti koneksi Meta.'],
  'otomasi': ['Otomasi','Otomasi membalas komentar atau DM secara otomatis berdasarkan kata kunci, misalnya orang yang komen "MAU" langsung menerima link produk lewat DM. Aturannya kamu yang menentukan, dan bisa dimatikan kapan saja. **Status: Sedang dibangun.**'],
  'statistik': ['Statistik','Statistik menunjukkan pengikut, mengikuti, suka, dan jumlah video akun TikTok yang terhubung, langsung di dashboard. Ke depan ditambah tayangan, interaksi, dan performa tiap post dibandingkan periode sebelumnya. **Status: Sudah jalan** untuk statistik akun TikTok; statistik per post sedang dibangun.'],
  'akun': ['Akun','Halaman akun untuk menghubungkan, menghubungkan ulang, dan memutus akun sosialmu. Koneksi selalu lewat halaman resmi platform, dan akses bisa dicabut kapan saja dari pengaturan platform terkait. Saat ini TikTok yang sudah tersambung; Instagram, Threads, dan Fanspage menyusul. **Status: Sudah jalan** untuk TikTok.'],
  'workspace': ['Workspace','Workspace adalah ruang terpisah per brand atau klien di dalam satu akun BeresKonten, masing-masing dengan akun sosial, post, dan medianya sendiri. Ini fitur utama tipe akun Bisnis yang mengelola banyak brand sekaligus. **Status: Sedang dibangun.**'],
  'anggota': ['Anggota tim','Undang staf atau klien ke workspace dengan akun BeresKonten mereka sendiri, lalu atur fitur apa saja yang boleh mereka buka. Jadi tidak perlu berbagi kata sandi akun sosial ke siapa pun. **Status: Sedang dibangun.**'],
  'pengaturan': ['Pengaturan','Pengaturan berisi profil, pilihan tipe akun Creator, Bisnis, atau Developer, dan notifikasi. Mode akun bisa diganti kapan saja dari dashboard dan langsung tersimpan. **Status: Sudah jalan** untuk ganti mode akun; pengaturan lain menyusul.'],
  'ai': ['Hubungkan AI','BeresKonten disiapkan supaya bisa dihubungkan ke AI agent lewat MCP, sehingga AI bisa membantu membuat dan menjadwalkan post atas perintahmu. Data yang dipakai AI sama dengan data dashboard, tidak ada jalur belakang. **Status: Sedang dibangun.**'],
  'n8n': ['n8n','Node n8n memungkinkan posting dan penjadwalan dari workflow otomatis, misalnya post terbit memicu langkah berikutnya di sistemmu. Cocok untuk tipe akun Developer yang sudah memakai otomasi sendiri. **Status: Sedang dibangun.**'],
  'batasan': ['Batasan','Kami tulis batasannya terang-terangan supaya tidak ada kejutan. TikTok sebelum aplikasi lolos audit: Direct Post terkunci privat "Hanya saya" dan akun posting harus privat, atau gunakan mode draf ke kotak masuk. Instagram, Threads, dan Fanspage menunggu koneksi Meta dan izin akses resmi untuk pengguna umum. **Status: Sudah jalan** sebagai halaman informasi; batasnya berubah mengikuti audit platform.'],
  'keamanan': ['Keamanan & privasi','Token akses platform disimpan sebagai secret terenkripsi dan tidak dijual atau dibagikan ke pihak lain. BeresKonten tidak pernah meminta kata sandi akun media sosialmu; semua koneksi lewat halaman resmi platform. Kamu bisa mencabut akses kapan saja dan meminta penghapusan data. **Status: Sudah jalan.**'],
  'bantuan': ['Bantuan','Kalau post gagal, antrean menampilkan alasannya dalam bahasa sederhana dan ada tombol coba lagi. Masalah yang sering muncul: akun belum terhubung ulang setelah izin dicabut, foto bukan JPEG untuk TikTok, atau akun TikTok belum privat saat Direct Post sebelum audit. Kalau masih buntu, hubungi kami lewat dashboard. **Status: Sudah jalan** sebagai halaman bantuan dasar.'],
  'tiktok': ['TikTok','Hubungkan akun TikTok lewat Login Kit resmi, tanpa pernah memasukkan kata sandi ke BeresKonten. Kamu bisa menerbitkan foto langsung (Direct Post) atau mengirimnya sebagai draf ke kotak masuk TikTok untuk diedit dulu. Dashboard menampilkan pengikut, mengikuti, suka, dan jumlah video dari akun yang terhubung. **Status: sudah jalan di Sandbox; sebelum audit TikTok lolos, Direct Post terkunci privat "Hanya saya" dan akun posting harus privat.**'],
  'instagram': guide.instagram.slice(0,2),
  'threads': guide.threads.slice(0,2),
  'facebook': guide.facebook.slice(0,2),
  'youtube': ['YouTube','Upload video dan Shorts terjadwal dengan judul, deskripsi, dan pengaturan privasi dari dashboard. Komentar dan statistik channel akan tampil di BeresKonten. **Status: backend siap (OAuth, upload terjadwal, komentar, statistik); koneksi dibuka setelah konfigurasi Google selesai.**'],
  'linkedin': ['LinkedIn','Posting teks, foto, video, dan link ke profil pribadi atau halaman perusahaan. Cocok untuk mode Bisnis yang mengelola brand dan tim. **Status: backend siap (OAuth, teks maks 3.000 ditolak bila lebih, gambar/multi-gambar/video/article/link, visibility, riwayat/best-times/audience Page, komentar organisasi; Page/komentar/audience butuh Community Management API disetujui); menunggu app LinkedIn Developer terkonfigurasi.**'],
  'x': ['X','Hubungkan akun X lewat OAuth2 PKCE resmi, posting teks/media/reply/thread terjadwal, history dan metrik publik. Posting X berbayar pay-per-use dari kredit app pemilik (estimasi USD 0,015/post tanpa URL, USD 0,20/post berisi URL; tarif dapat berubah). **Status: backend siap; belum dikonfigurasi sampai X_CLIENT_ID dan kredit app dipasang pemilik.**'],
  'telegram': ['Telegram','Hubungkan bot milikmu sendiri dari BotFather ke channel/group, kirim teks/foto/video/dokumen/album terjadwal. Bot harus admin channel dengan hak post messages atau anggota group yang boleh mengirim pesan. Bot API tidak menyediakan history/view channel umum. **Status: backend siap dengan bot token pengguna terenkripsi.**'],
  'discord': ['Discord','Undang bot BeresKonten ke server Discord lewat OAuth resmi (perlu Manage Server), posting teks/media/embed/thread ke channel yang dapat diposting bot. Discord tidak menyediakan analytics view guild umum; isi pesan orang lain dapat kosong tanpa Message Content intent. **Status: backend siap; belum dikonfigurasi sampai aplikasi Discord dan bot token dipasang pemilik.**'],
  'pinterest': ['Pinterest','Posting Pin gambar/video ke board Pinterest dari kalender yang sama, link boleh non-Shopee. **Status: backend siap (OAuth, sync board, buat board hanya bila boards:write diaktifkan konfigurasi dan diberikan koneksi, posting Pin terjadwal, riwayat/best-times/audience, analytics, helper Pin affiliate Shopee dengan disclosure otomatis); app Pinterest Trial masih pending, jadi connect/posting live belum terverifikasi dan Pin Trial hanya sandbox/terlihat pemilik setelah disetujui. Standard diperlukan untuk publik/pengguna umum.**'],
  'api': ['Pengenalan API','REST API BeresKonten memakai JSON dan autentikasi `Authorization: Bearer <api_key>`. API yang sama dipakai dashboard, jadi yang bisa dilakukan di dashboard bisa diotomatiskan. Waktu dikirim dengan zona waktu, misalnya `2026-12-30T09:00:00+07:00`. **Status: API dasar live di Cloudflare Worker; API key per akun sedang dibangun.**'],
  'api/posts': ['API Post','Buat post, jadwalkan, terbitkan sekarang, ubah, batalkan, dan coba ulang yang gagal lewat endpoint posts dan deliveries. Setiap tujuan platform punya status sendiri supaya kegagalan satu platform tidak mengulang yang sudah terbit. Kirim `Idempotency-Key` saat membuat post supaya request dobel tidak jadi post dobel. **Status: endpoint dasar sudah ada dan terdokumentasi di API reference.**'],
  'api/media': ['API Media','Upload foto dan video sekali, lalu pakai ulang di banyak post dari pustaka media. Media juga bisa diambil dari URL publik. **Status: sedang dibangun; saat ini post memakai URL foto publik (JPEG).**'],
  'api/komentar-statistik': ['API Komentar & statistik','Baca komentar, balas sebagai pemilik akun, dan baca metrik akun serta post lewat API. Statistik TikTok dasar sudah tampil di dashboard. **Status: sebagian (statistik akun TikTok), komentar dan statistik per post sedang dibangun.**'],
  'api/webhook': ['Webhook','Kelola endpoint dan periksa riwayat pengiriman bertanda tangan di /docs/api/webhook.'],
  'api/error': ['Error','Error dikembalikan sebagai JSON dengan kode dan pesan bahasa sederhana, misalnya `unauthorized` bila API key salah. Pesan kegagalan posting ditulis supaya pengguna awam paham sebabnya dan tahu langkah berikutnya. **Status: format dasar sudah dipakai; katalog kode lengkap sedang disusun.**'],
  'api/rate-limit': ['Rate limit','Request API dibatasi per menit per akun supaya adil dan aman, dengan header sisa kuota di respons. Bila kena batas, tunggu sampai reset lalu coba lagi dengan jeda bertambah. **Status: sedang dibangun.**'],
  'mcp': ['Tool MCP','Server MCP BeresKonten akan memungkinkan AI agent seperti Claude dan ChatGPT menjadwalkan konten, membaca antrean, dan membalas komentar atas izinmu. Akses baca dan tulis dipisah supaya AI tidak bisa menerbitkan tanpa izin tulis. **Status: sedang dibangun.**'],
  'checklist': ['Checklist fitur','Sudah jalan: login TikTok Sandbox, posting foto Direct Post/draf, dashboard di bereskonten.pages.dev, jadwal + cron tiap menit, antrean data asli, mode akun Creator/Bisnis/Developer, docs lengkap, REST API dasar. Belum: Instagram/Threads/Fanspage live, kalender geser, ide, media, link pendek, komentar, inbox, otomasi, workspace, anggota tim, MCP, n8n, paket & pembayaran. **Status: checklist live di /docs/checklist, diperbarui tiap fitur selesai.**'],
  'api-reference': ['API Reference','Sudah ada: `GET /health`, `GET /v1/openapi.json`, `GET /v1/me`, destinations (list/create/get/delete/test), posts (list/create/get/patch/delete), schedule, publish-now, cancel, deliveries, retry, mark-done, dan insights summary. Akan dibangun: akun, media, komentar, inbox DM, ide, link pendek, workspace, connect link, webhook, API key per akun, MCP, n8n, dan API langganan (cek paket, tagihan QRIS, webhook pembayaran). **Status: referensi live di /docs/api-reference dan OpenAPI di /v1/openapi.json.**'],
  'changelog': ['Changelog','31 Desember 2026: UX lintas halaman (PR #34–#37), perbaikan temuan kritis audit backend (CSRF OAuth, tanpa fallback token global, scope admin khusus super admin, host tepercaya), dan QRIS Listener (karantina payable, webhook idempoten, rate limit atomik; secret webhook di BeresKonten belum terpasang sehingga invoice QRIS masih ditolak jujur). 29 Desember 2026: BeresKonten lahir — repo GitHub, backend Cloudflare Worker + D1 + cron, logo dan favicon resmi, aplikasi TikTok Developer + Sandbox, login dan posting foto pertama, izin profil/statistik/video publik, dashboard pindah ke bereskonten.pages.dev dengan UI baru, mode akun Creator/Bisnis/Developer, dan situs dokumentasi lengkap dengan navbar dan sidebar. **Status: changelog live di /docs/changelog.**'],
};
const docsPage = (slug) => {
  const [title, body] = DOC_PAGES[slug] || DOC_PAGES[''];
  const SECTIONS = {
    panduan: [['Mulai',['','mulai','paket']],['Dashboard',['buat-post','kalender','ide','media','link','komentar','feed','inbox','otomasi','statistik','akun','workspace','anggota','pengaturan']],['Pakai dengan AI',['ai']],['Integrasi',['n8n']],['Lainnya',['batasan','keamanan','bantuan','checklist']]],
    platform: [['Platform',['tiktok','instagram','threads','facebook','youtube','linkedin','x','telegram','discord','pinterest']]],
    developer: [['REST API',['api','api/posts','api/media','api/komentar-statistik','api/webhook','api/error','api/rate-limit']],['MCP',['mcp']],['Referensi',['api-reference','changelog']]],
  };
  const section = slug.startsWith('api')||slug==='mcp'||slug==='changelog' ? 'developer' : ['tiktok','instagram','threads','facebook','youtube','linkedin','x','telegram','discord','pinterest'].includes(slug) ? 'platform' : 'panduan';
  return new Response(docsView({ slug, title, body, section, sections: SECTIONS, pages: DOC_PAGES }), {headers:{'content-type':'text/html; charset=utf-8'}});
};

const now = () => new Date().toISOString();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const fail = (status, code, message) => json({ error: { code, message } }, status);
// Error domain dengan rincian aman untuk klien (mis. post_ids media_in_use);
// bentuk dasar {error:{code,message}} tetap, details hanya tambahan.
const failErr = (err, fallbackCode) => json({ error: { code: err.code || fallbackCode, message: err.message, ...(err.details ? { details: err.details } : {}) } }, err.status || 400);

// --- Isolasi pemilik (soft-launch blocker #1) ---
// Klaim baris legacy (pra-pengikatan user) ke user paling awal, sekali jalan
// idempoten; hapus API key uji yatim tak terikat user. Key yang pernah
// ditempel di chat tidak bisa diidentifikasi dari sini: pemilik wajib
// mencabutnya dari dashboard (nama key terlihat di sana).
let isolationMigrated = false;
async function ensureIsolation(env) {
  if (isolationMigrated) return;
  await ensureAccountSchema(env).catch(() => {});
  await ensurePostSchema(env).catch(() => {});
  const owner = await legacyOwnerId(env).catch(() => null);
  if (owner) {
    const ws = await env.DB.prepare('SELECT id FROM workspaces WHERE user_id = ? ORDER BY is_default DESC, created_at LIMIT 1').bind(owner).first().catch(() => null);
    for (const t of ['destinations', 'connections', 'posts']) {
      await env.DB.prepare(`UPDATE ${t} SET user_id = COALESCE(user_id, ?), workspace_id = COALESCE(workspace_id, ?) WHERE user_id IS NULL`)
        .bind(owner, ws?.id || null).run().catch(() => {});
    }
  }
  await env.DB.prepare("DELETE FROM api_keys WHERE user_id IS NULL AND (name LIKE 'uji-%' OR name LIKE 'test-%' OR name LIKE 'uji_%')").run().catch(() => {});
  isolationMigrated = true;
}
async function accessibleWsIds(env, userId) {
  if (!userId) return [];
  const rows = await accessibleWorkspaces(env, { id: userId }).catch(() => []);
  return rows.map((w) => w.id);
}
async function ownedDestination(env, userId, id) {
  if (!id) return null;
  const row = await env.DB.prepare('SELECT * FROM destinations WHERE id = ? OR chat_id = ?').bind(id, id).first().catch(() => null);
  if (!row) return null;
  const [wsIds, legacy] = await Promise.all([accessibleWsIds(env, userId), legacyOwnerId(env).catch(() => null)]);
  return canAccessDestination(row, userId, wsIds, legacy) ? row : null;
}
async function ownedPost(env, userId, id) {
  const row = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first().catch(() => null);
  if (!row) return null;
  const [wsIds, legacy] = await Promise.all([accessibleWsIds(env, userId), legacyOwnerId(env).catch(() => null)]);
  return canAccessDestination(row, userId, wsIds, legacy) ? row : null;
}
async function knownDeliveries(env, destinationId) {
  const { results } = await env.DB.prepare(`SELECT id AS delivery_id,post_id,provider_message_id,provider_post_id
    FROM deliveries WHERE destination_id=? AND status='published'`).bind(destinationId).all().catch(() => ({ results: [] }));
  const known = new Map();
  for (const row of results || []) {
    for (const id of [row.provider_post_id, row.provider_message_id]) {
      if (id) known.set(String(id), row);
    }
  }
  return known;
}

async function knownPlatformDeliveries(env, destinationId) {
  return knownDeliveries(env, destinationId);
}
const knownTikTokDeliveries = knownDeliveries;
// Halaman riwayat resmi LinkedIn/Pinterest dalam bentuk platform-post
// yang sama dengan TikTok. Cursor tidak dibuka kedua API pada bacaan
// ini, jadi has_more jujur false pada batas limit yang diminta.
async function linkedinPlatformPage(env, apiUserId, destination, { limit = 25 } = {}) {
  const [posts, known] = await Promise.all([
    linkedinPosts(env, destination, limit, apiUserId),
    knownPlatformDeliveries(env, destination.id),
  ]);
  return { data: posts.map((post) => normalizePlatformPost('linkedin', post, destination, known)),
    cursor: null, has_more: false, source: 'linkedin_posts_api' };
}
async function pinterestPlatformPage(env, apiUserId, destination, { limit = 25 } = {}) {
  const [pins, known] = await Promise.all([
    pinterestPins(env, destination, limit, apiUserId),
    knownPlatformDeliveries(env, destination.id),
  ]);
  return { data: pins.map((pin) => normalizePlatformPost('pinterest',
      { ...pin, text: pin.description }, destination, known)),
    cursor: null, has_more: false, source: 'pinterest_api_v5' };
}
async function platformHistoryPage(env, apiUserId, destination, opts = {}) {
  if (destination.platform === 'tiktok') return tikTokPlatformPage(env, apiUserId, destination, opts);
  if (destination.platform === 'linkedin') return linkedinPlatformPage(env, apiUserId, destination, opts);
  if (destination.platform === 'pinterest') return pinterestPlatformPage(env, apiUserId, destination, opts);
  throw Object.assign(new Error('Riwayat platform ini belum didukung'), { status: 404, code: 'not_found' });
}
async function tikTokPlatformPage(env, apiUserId, destination, { cursor, limit = 20 } = {}) {
  const token = await connectionToken(env, 'tiktok', {
    connectionId: destination.connection_id, ownerUserId: apiUserId, destination,
  });
  if (!token) throw Object.assign(new Error('TikTok belum terhubung atau token kedaluwarsa'), { status: 401, code: 'needs_reauth' });
  const [page, known] = await Promise.all([
    tiktokVideos(token, { cursor, limit }), knownDeliveries(env, destination.id),
  ]);
  return {
    data: page.data.map((video) => normalizeTikTokPlatformPost(video, destination, known)),
    cursor: page.cursor, has_more: page.has_more, source: 'tiktok_display_api',
  };
}

const WAVE_FIELDS = {
  instagram: 'id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp,username,like_count,comments_count,children{id,media_type,media_url,thumbnail_url}',
  facebook: 'id,message,created_time,permalink_url,full_picture,shares,likes.limit(0).summary(true),comments.limit(0).summary(true),attachments{media_type,media{image{src},source},subattachments{data{media_type,media{image{src},source},target{id}}}}',
  threads: 'id,username,text,permalink,timestamp,media_type,media_url,thumbnail_url,shortcode,is_quote_post,topic_tag,link_attachment_url,has_replies,hide_status,reply_audience,poll_attachment,alt_text,is_reply,root_post,replied_to,quoted_post,reposted_post,children{id,media_type,media_url,thumbnail_url}',
};
async function localTodayUtc(env, destinationId) {
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const { results } = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM deliveries
    WHERE destination_id=? AND created_at>=? GROUP BY status`)
    .bind(destinationId, start.toISOString()).all().catch(() => ({ results: [] }));
  return Object.fromEntries((results || []).map((r) => [r.status, Number(r.n)]));
}
async function wavePlatformPage(env, apiUserId, destination, { cursor, limit = 25 } = {}) {
  const lim = Math.min(Math.max(Number(limit) || 25, 1), destination.platform === 'youtube' ? 50 : 100);
  const known = await knownDeliveries(env, destination.id);
  const after = cursor ? `&after=${encodeURIComponent(cursor)}` : '';
  if (destination.platform === 'instagram') {
    const { igId, token } = await instagramContext(env, destination.id, apiUserId);
    const raw = await igGet(`${graphId(igId)}/media?fields=${WAVE_FIELDS.instagram}&limit=${lim}${after}`, token);
    return { data: (raw.data || []).map((r) => normalizeWavePost('instagram', r, destination, known)),
      cursor: raw.paging?.cursors?.after || null, has_more: Boolean(raw.paging?.next),
      source: 'instagram_graph_api' };
  }
  if (destination.platform === 'facebook') {
    const { pageId, token, metaToken } = await facebookContext(env, destination.id, apiUserId);
    const raw = await graphGetFallback(
      `https://graph.facebook.com/v21.0/${graphId(pageId)}/published_posts?fields=${encodeURIComponent(WAVE_FIELDS.facebook)}&limit=${lim}${after}`,
      token, metaToken);
    return { data: (raw.data || []).map((r) => normalizeWavePost('facebook', r, destination, known)),
      cursor: raw.paging?.cursors?.after || null, has_more: Boolean(raw.paging?.next),
      source: 'facebook_graph_api' };
  }
  if (destination.platform === 'threads') {
    const { userId, token } = await threadsContext(env, destination.id, apiUserId);
    const raw = await thGet(`${graphId(userId)}/threads?fields=${WAVE_FIELDS.threads}&limit=${lim}${after}`, token);
    return { data: (raw.data || []).map((r) => normalizeWavePost('threads', r, destination, known)),
      cursor: raw.paging?.cursors?.after || null, has_more: Boolean(raw.paging?.next),
      source: 'threads_api' };
  }
  if (destination.platform === 'youtube') {
    const { token } = await youtubeContext(env, destination.id, apiUserId);
    const ch = (await ytGet('channels?part=contentDetails&mine=true', token)).items?.[0];
    const uploads = ch?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploads) return { data: [], cursor: null, has_more: false, source: 'youtube_data_api' };
    const pl = await ytGet(`playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploads)}&maxResults=${lim}${cursor ? '&pageToken=' + encodeURIComponent(cursor) : ''}`, token);
    const ids = (pl.items || []).map((i) => i.contentDetails?.videoId).filter(Boolean);
    let videos = [];
    if (ids.length) {
      videos = (await ytGet(`videos?part=snippet,statistics,contentDetails,status&id=${ids.map(encodeURIComponent).join(',')}`, token)).items || [];
    }
    const byId = new Map(videos.map((v) => [v.id, v]));
    return { data: ids.map((id) => normalizeWavePost('youtube', byId.get(id) || { id }, destination, known)),
      cursor: pl.nextPageToken || null, has_more: Boolean(pl.nextPageToken),
      source: 'youtube_data_api' };
  }
  throw Object.assign(new Error(`Platform ${destination.platform} tidak didukung di sini`),
    { status: 422, code: 'platform_not_supported' });
}
async function waveSinglePost(env, apiUserId, destination, postId) {
  const known = await knownDeliveries(env, destination.id);
  const notFound = () => Object.assign(new Error('Post platform tidak ditemukan untuk akun ini'),
    { status: 404, code: 'not_found' });
  if (destination.platform === 'instagram') {
    const { token } = await instagramContext(env, destination.id, apiUserId);
    const row = await igGet(`${graphId(postId)}?fields=${WAVE_FIELDS.instagram}`, token);
    if (destination.username && row.username && row.username !== destination.username) throw notFound();
    return normalizeWavePost('instagram', row, destination, known);
  }
  if (destination.platform === 'facebook') {
    const { pageId, token, metaToken } = await facebookContext(env, destination.id, apiUserId);
    if (String(postId).includes('_') && !String(postId).startsWith(String(pageId) + '_')) throw notFound();
    const row = await graphGetFallback(
      `https://graph.facebook.com/v21.0/${graphId(postId)}?fields=${encodeURIComponent(WAVE_FIELDS.facebook + ',insights.metric(post_media_view)')}`,
      token, metaToken).catch(async (err) => {
        if (err.status && err.status < 500) throw err;
        return graphGetFallback(`https://graph.facebook.com/v21.0/${graphId(postId)}?fields=${encodeURIComponent(WAVE_FIELDS.facebook)}`, token, metaToken);
      });
    return normalizeWavePost('facebook', row, destination, known);
  }
  if (destination.platform === 'threads') {
    const { token } = await threadsContext(env, destination.id, apiUserId);
    const row = await thGet(`${graphId(postId)}?fields=${WAVE_FIELDS.threads}`, token);
    if (destination.username && row.username && row.username !== destination.username) throw notFound();
    return normalizeWavePost('threads', row, destination, known);
  }
  if (destination.platform === 'youtube') {
    const { token } = await youtubeContext(env, destination.id, apiUserId);
    const row = (await ytGet(`videos?part=snippet,statistics,contentDetails,status&id=${encodeURIComponent(postId)}`, token)).items?.[0];
    if (!row || (destination.chat_id && row.snippet?.channelId !== destination.chat_id)) throw notFound();
    return normalizeWavePost('youtube', row, destination, known);
  }
  throw notFound();
}
async function wavePublishingLimit(env, apiUserId, destination) {
  const local = await localTodayUtc(env, destination.id);
  if (destination.platform === 'instagram') {
    const { igId, token } = await instagramContext(env, destination.id, apiUserId);
    const raw = await igGet(`${graphId(igId)}/content_publishing_limit?fields=config,quota_usage`, token);
    return { account_id: destination.id, ...publishingLimitShape('instagram', raw.data, local),
      source: 'instagram_graph_api' };
  }
  if (destination.platform === 'threads') {
    const { userId, token } = await threadsContext(env, destination.id, apiUserId);
    const raw = await thGet(`${graphId(userId)}/threads_publishing_limit?fields=quota_usage,config`, token);
    return { account_id: destination.id, ...publishingLimitShape('threads', raw.data, local),
      source: 'threads_api' };
  }
  if (destination.platform === 'youtube') {
    await youtubeContext(env, destination.id, apiUserId);
    return { account_id: destination.id, ...youtubeQuotaInfo(local), source: 'google_quota_documentation' };
  }
  if (destination.platform === 'facebook') {
    const { pageId, token } = await facebookContext(env, destination.id, apiUserId);
    const res = await fetch(`https://graph.facebook.com/v21.0/${graphId(pageId)}?fields=id,name`,
      { headers: { authorization: `Bearer ${token}` } });
    const parse = (h) => { try { return h ? JSON.parse(h) : null; } catch { return h; } };
    return { account_id: destination.id, platform: 'facebook', page_id: pageId,
      quota_usage: null, config: null,
      app_usage: parse(res.headers.get('x-app-usage')),
      business_use_case_usage: parse(res.headers.get('x-business-use-case-usage')),
      local_today_utc: local,
      note: 'Meta tidak membuka sisa kuota terbit per Fanspage; persen pemakaian aplikasi/use-case dari header resmi dan hitungan lokal berlabel.',
      source: 'facebook_graph_api_headers' };
  }
  throw Object.assign(new Error(`publishing-limit ${destination.platform} tidak disediakan API resmi yang terhubung`),
    { status: 422, code: 'platform_not_supported' });
}

// CSRF: form dashboard wajib same-origin (Origin/Referer cocok) atau token
// _csrf/x-csrf-token valid. Tanpa ubah UI: browser selalu kirim Origin di POST.
async function csrfGuard(env, request, url) {
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const same = (v) => { try { return v && new URL(v).origin === trustedOrigin(request, url); } catch { return false; } };
  if (origin) return origin === trustedOrigin(request, url);
  if (referer) return same(referer);
  if (!origin && !referer) return verifyCsrf(env, request).catch(() => false);
  return false;
}

const AUTOMATIC_PLATFORMS = ['tiktok', 'instagram', 'threads', 'facebook', 'telegram', 'youtube', 'linkedin', 'pinterest', 'x', 'discord'];
function publicDestination(d) {
  let metadata = null; try { metadata = d.metadata ? JSON.parse(d.metadata) : null; } catch (e) {}
  return {
    id: d.id, platform: d.platform, name: d.name, chat_id: d.chat_id || null,
    username: d.username || null, workspace_id: d.workspace_id || null,
    metadata, created_at: d.created_at, updated_at: d.updated_at || null,
    capability: AUTOMATIC_PLATFORMS.includes(d.platform) ? 'automatic' : 'action_needed',
  };
}
function publicDelivery(d) {
  const { claim_token, claim_expires_at, ...rest } = d || {};
  return rest;
}
function publicPost(p) {
  const destinationIds = JSON.parse(p.destination_ids || '[]');
  const variants = JSON.parse(p.caption_variants || '{}');
  const content = storedPostContent(p);
  const { media_items, target_media, thread_parts, target_options, ...rest } = p;
  return { ...rest, content: p.text ?? null, profile_id: p.workspace_id || null,
    destination_ids: destinationIds, caption_variants: variants,
    media_items: content.media_items, target_media: content.target_media,
    thread_parts: content.thread_parts, target_options: content.target_options,
    targets: destinationIds.map((id) => ({ account_id: id, content: variants[id] ?? null,
      media_items: content.target_media[id] || content.media_items,
      options: content.target_options[id] || {} })),
    media: content.media_items };
}
async function resolvePostMedia(env, userId, wsIds, origin, ids = [], urls = [], items = []) {
  const resolved = [...items];
  for (const itemUrl of urls || []) resolved.push({ url: validatePublicHttpsUrl(itemUrl, 'media_url').toString() });
  for (const mediaId of ids || []) {
    const asset = await getMedia(env, { id: mediaId, userId, workspaceIds: wsIds });
    if (!asset) throw Object.assign(new Error(`Media ${mediaId} tidak ditemukan`), { status: 400, code: 'media_not_found' });
    if (asset.status !== 'ready') throw Object.assign(new Error(`Media ${mediaId} belum ready`), { status: 409, code: 'media_not_ready' });
    resolved.push({ id: mediaId, url: asset.source_url || new URL(asset.public_path, origin).toString(), type: asset.kind || undefined });
  }
  return normalizeMediaItems(resolved);
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}


function platformError(message, status, headers, errorCode) {
  const err = new Error(message);
  err.status=status>=400 && status<600?status:502;
  const backoff = quotaBackoff({ status, headers, errorCode });
  err.code = status===401 || status===403 || [10,190,200].includes(Number(errorCode)) ||
    ['access_token_invalid','scope_not_authorized','invalid_grant'].includes(errorCode)
    ? 'needs_reauth' : backoff.retryable ? 'rate_limited'
    : (status===408 || status===425 || status>=500) ? 'unknown' : 'failed';
  if (err.code==='needs_reauth') { err.message=reconnectMessage; err.status=status===401?401:403; }
  err.retryAfter = backoff.retryable ? Math.ceil(backoff.delay_ms / 1000) : null;
  err.quotaUsagePercent = backoff.usage_percent;
  return err;
}
const graphId = (id) => encodeURIComponent(String(id));
async function graphCall(url, token, payload) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    const err = new Error('Platform tidak terjangkau');
    err.code = 'unknown';
    throw err;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body.error && body.error.code && body.error.code !== 'ok')) throw platformError(`${body.error?.code || ''} ${body.error?.message || `HTTP ${res.status}`}`.trim(), res.status, res.headers, body.error?.code);
  return body;
}
async function graphGet(url, token) {
  let res;
  try { res = await fetch(url, { headers: { authorization: `Bearer ${token}` } }); }
  catch (e) { const err = new Error('Platform tidak terjangkau'); err.code = 'unknown'; throw err; }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw platformError(`${body.error?.code || ''} ${body.error?.message || `HTTP ${res.status}`}`.trim(), res.status, res.headers, body.error?.code);
  return body;
}

// --- Kepemilikan token platform (audit kritis #2) ---
// Token env/global dan koneksi terbaru global TIDAK pernah dipakai untuk
// user biasa. Token hanya dari: koneksi eksplisit milik pemanggil/
// destination/workspace yang bisa diakses, koneksi terbaru milik pemanggil
// sendiri, atau token env khusus super admin (operator).
async function isSuperUserId(env, userId) {
  if (!userId) return false;
  const row = await env.DB.prepare('SELECT is_admin FROM users WHERE id = ?')
    .bind(userId).first().catch(() => null);
  return Number(row?.is_admin) === 1;
}
async function envTokenAllowed(env, ownerUserId, destination = null) {
  const uid = ownerUserId || destination?.user_id || null;
  return uid ? isSuperUserId(env, uid) : false;
}
function needsReauth(message) {
  return Object.assign(new Error(message), { code: 'needs_reauth', status: 401 });
}
// Ambil baris koneksi platform yang sah untuk pemanggil/destination.
// connectionId eksplisit diverifikasi kepemilikannya; tanpa connectionId
// hanya koneksi milik ownerUserId (atau pemilik destination) yang dicari.
async function ownedConnection(env, platform, { connectionId = null, ownerUserId = null, destination = null } = {}) {
  let row = null;
  if (connectionId) {
    row = await env.DB.prepare('SELECT * FROM connections WHERE id = ? AND platform = ?')
      .bind(connectionId, platform).first().catch(() => null);
    if (!row) return null;
  } else {
    const uid = ownerUserId || destination?.user_id || null;
    if (!uid) return null;
    row = await env.DB.prepare(
      'SELECT * FROM connections WHERE platform = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1')
      .bind(platform, uid).first().catch(() => null);
    if (!row) return null;
  }
  const caller = ownerUserId || null;
  if (caller && row.user_id && row.user_id !== caller) {
    // Anggota workspace boleh memakai koneksi destination workspace itu.
    const wsIds = await accessibleWsIds(env, caller).catch(() => []);
    const viaDestination = destination && destination.connection_id === row.id
      && destination.workspace_id && wsIds.includes(destination.workspace_id);
    const viaWorkspace = row.workspace_id && wsIds.includes(row.workspace_id);
    if (!viaDestination && !viaWorkspace) {
      throw Object.assign(new Error('Koneksi platform ini milik user lain'), { code: 'forbidden', status: 403 });
    }
  }
  if (caller && !row.user_id) {
    // Koneksi legacy tanpa pemilik tidak bisa diklaim user biasa; hanya
    // super admin (operator) yang boleh memakainya.
    if (!(await isSuperUserId(env, caller))) {
      throw needsReauth('Koneksi platform ini belum terikat akun BeresKonten. Hubungkan ulang dari dashboard.');
    }
  }
  return row;
}
async function connectionToken(env, platform, opts = {}) {
  const row = await ownedConnection(env, platform, opts);
  const expiry=expiryMs(row?.expires_at);
  if (platform === 'tiktok' && row?.refresh_token && expiry !== null && expiry <= Date.now() + 60000) {
    const clientKey = env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY;
    const clientSecret = env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET;
    if (clientKey && clientSecret) {
      const refresh = await decryptToken(env, row.refresh_token);
      const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST', redirect: 'error',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret,
          grant_type: 'refresh_token', refresh_token: refresh }).toString(),
      }).catch(() => null);
      const data = await res?.json().catch(() => ({}));
      if (res?.ok && data.access_token) {
        const expiresAt = new Date(Date.now() + Math.min(Number(data.expires_in) || 7200, 31536000) * 1000).toISOString();
        const updated = await env.DB.prepare(
          'UPDATE connections SET access_token = ?, refresh_token = ?, scope = COALESCE(?, scope), expires_at = ?, updated_at = ? WHERE id = ? AND access_token IS ?'
        ).bind(await encryptTokenValue(env, data.access_token),
          await encryptTokenValue(env, data.refresh_token || refresh), data.scope || null,
          expiresAt, now(), row.id, row.access_token ?? null).run();
        if ((updated?.meta?.changes ?? 0) === 1) return data.access_token;
        const fresh = await env.DB.prepare('SELECT access_token, expires_at FROM connections WHERE id = ?').bind(row.id).first();
        if (fresh?.access_token && expiryMs(fresh.expires_at) > Date.now()) return decryptToken(env, fresh.access_token);
      }
    }
  }
  if (expiry!==null && expiry<=Date.now()) throw needsReauth(reconnectMessage);
  return row?.access_token ? decryptToken(env, row.access_token) : null;
}
async function metaConnectionToken(env, connectionId, ownerUserId = null, destination = null) {
  const token = await connectionToken(env, 'meta', { connectionId, ownerUserId, destination });
  if (token) return token;
  if (env.META_ACCESS_TOKEN && await envTokenAllowed(env, ownerUserId, destination)) return env.META_ACCESS_TOKEN;
  return null;
}
// Simpan destination dengan pemilik/workspace/koneksi asalnya. Destination
// milik user lain tidak pernah ditimpa: dibuat baris sendiri per workspace.
async function upsertDestination(env, item, opts = {}) {
  return withAccountQuotaLock(env, opts.ownerUserId || null, () => upsertDestinationLocked(env, item, opts));
}
async function upsertDestinationLocked(env, item, opts = {}) {
  await ensureConnectLinkSchema(env).catch(() => {});
  let existing = null;
  if (opts.workspaceId) {
    existing = await env.DB.prepare('SELECT * FROM destinations WHERE platform = ? AND chat_id = ? AND workspace_id = ?')
      .bind(item.platform, item.chat_id, opts.workspaceId).first().catch(() => null);
  }
  if (!existing && !opts.workspaceId) {
    const rows = await env.DB.prepare('SELECT * FROM destinations WHERE platform = ? AND chat_id = ? ORDER BY created_at')
      .bind(item.platform, item.chat_id).all().catch(() => ({ results: [] }));
    existing = (rows.results || []).find((r) => !r.user_id || r.user_id === opts.ownerUserId) || null;
    if (existing && opts.workspaceId && existing.workspace_id && existing.workspace_id !== opts.workspaceId) existing = null;
  }
  const meta = ['facebook','instagram'].includes(item.platform);
  const metadata = JSON.stringify(item.metadata || {});
  if (existing) {
    if (meta && (existing.user_id !== opts.ownerUserId ||
        (existing.workspace_id || null) !== (opts.workspaceId || null))) throw tenantConflict();
    const updated = await env.DB.prepare(`UPDATE destinations SET name = ?, username = ?, metadata = ?, updated_at = ?,
        user_id = COALESCE(?, user_id), workspace_id = COALESCE(?, workspace_id), connection_id = COALESCE(?, connection_id)
      WHERE id = ? AND user_id IS ? AND workspace_id IS ?`)
      .bind(item.name, item.username || null, metadata, now(), opts.ownerUserId || null, opts.workspaceId || null, opts.connectionId || null, existing.id, existing.user_id ?? null, existing.workspace_id ?? null).run();
    if (updated.meta?.changes !== 1) throw tenantConflict();
    return { id: existing.id, ...item, user_id: opts.ownerUserId || existing.user_id || null, workspace_id: opts.workspaceId || existing.workspace_id || null };
  }
  if (opts.ownerUserId) await assertAccountLimit(env, opts.ownerUserId);
  const id = crypto.randomUUID();
  const inserted = await env.DB.prepare(`INSERT INTO destinations (id, platform, name, chat_id, username, metadata, user_id, workspace_id, connection_id, created_at, updated_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE ?=0 OR NOT EXISTS(SELECT 1 FROM destinations WHERE platform=? AND chat_id=?)`)
    .bind(id, item.platform, item.name, item.chat_id, item.username || null, metadata, opts.ownerUserId || null, opts.workspaceId || null, opts.connectionId || null, now(), now(), Number(meta), item.platform, item.chat_id ?? null).run();
  if (inserted.meta?.changes!==1) throw tenantConflict();
  return { id, ...item, user_id: opts.ownerUserId || null, workspace_id: opts.workspaceId || null };
}
async function facebookPageToken(env, pageId, connectionId, ownerUserId = null, destination = null) {
  if (!connectionId && env.META_PAGE_ACCESS_TOKEN
      && await envTokenAllowed(env, ownerUserId, destination)) return env.META_PAGE_ACCESS_TOKEN;
  const token = await metaConnectionToken(env, connectionId, ownerUserId, destination);
  if (!token) { const err = new Error('Meta belum disambungkan, buka /auth/meta/start untuk otorisasi'); err.code = 'needs_reauth'; throw err; }
  try {
    const page = await graphGet(`https://graph.facebook.com/v21.0/${graphId(pageId)}?fields=access_token,name`, token);
    if (page.access_token) return page.access_token;
  } catch (e) { if (e.code === 'unknown') throw e; }
  const accounts = await graphGet('https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token&limit=100', token);
  const found = (accounts.data || []).find((a) => String(a.id) === String(pageId));
  if (found?.access_token) return found.access_token;
  throw platformError('Token halaman Fanspage tidak ditemukan, hubungkan ulang Meta dan pilih halamannya', 403);
}
async function assertDestinationOwned(env, destination, ownerUserId) {
  if (!ownerUserId || !destination) return;
  if (destination.user_id === ownerUserId) return;
  const ws = await accessibleWsIds(env, ownerUserId).catch(() => []);
  if (destination.workspace_id && ws.includes(destination.workspace_id)) return;
  const err = new Error('Akun tujuan bukan milik user ini'); err.code = 'forbidden'; err.status = 403; throw err;
}
async function facebookContext(env, destinationId, ownerUserId = null, permission = null) {
  const destination = await destinationByPlatform(env, 'facebook', destinationId, ownerUserId, permission);
  return { destination, pageId: destination.chat_id,
    token: await facebookPageToken(env, destination.chat_id, destination.connection_id, ownerUserId, destination),
    metaToken: await metaConnectionToken(env, destination.connection_id, ownerUserId, destination) };
}
async function graphGetFallback(url, token, fallbackToken) {
  try { return await graphGet(url, token); }
  catch (e) {
    if (!fallbackToken || fallbackToken === token || e.code === 'unknown') throw e;
    return graphGet(url, fallbackToken);
  }
}
async function threadsConnection(env, connectionId, ownerUserId = null, destination = null) {
  const row = await ownedConnection(env, 'threads', { connectionId, ownerUserId, destination });
  if (!row?.access_token) throw needsReauth('Threads belum terhubung. Buka /auth/threads/start dulu.');
  return { ...row, access_token: await decryptToken(env, row.access_token) };
}
async function threadsGet(path, token) {
  const res = await fetch('https://graph.threads.net/v1.0/' + path, { headers: { authorization: 'Bearer ' + token } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw Object.assign(new Error(data.error?.message || ('Threads API ' + res.status)), { code: 'failed' });
  return data;
}


// YouTube: OAuth Google terpisah dari login utama. Butuh redirect URI
// /auth/youtube/callback terdaftar di OAuth client yang sama, YouTube Data
// API v3 + YouTube Analytics API aktif, dan scope di bawah di consent screen.
const YT_SCOPES = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/yt-analytics.readonly';
async function youtubeConnection(env, connectionId, ownerUserId) {
  // Token YouTube tidak boleh bocor antar-user: tanpa connection_id eksplisit,
  // hanya koneksi milik pemilik API key yang dipakai. Koneksi legacy tanpa
  // user_id hanya untuk master key (ownerUserId null).
  const row = connectionId
    ? await env.DB.prepare("SELECT * FROM connections WHERE id = ? AND platform = 'youtube'").bind(connectionId).first().catch(() => null)
    : ownerUserId
      ? await env.DB.prepare("SELECT * FROM connections WHERE platform = 'youtube' AND user_id = ? ORDER BY created_at DESC LIMIT 1").bind(ownerUserId).first().catch(() => null)
      : null; // tanpa pemilik tidak ada fallback koneksi global
  if (row && ownerUserId && row.user_id !== ownerUserId) throw Object.assign(new Error('Koneksi YouTube ini belum terikat akunmu. Hubungkan ulang.'), { code: 'needs_reauth' });
  if (!row?.access_token && !row?.refresh_token) throw Object.assign(new Error('YouTube belum terhubung. Buka /auth/youtube/start dulu.'), { code: 'needs_reauth' });
  return { ...row, access_token: row.access_token ? await decryptToken(env, row.access_token) : null, refresh_token: row.refresh_token ? await decryptToken(env, row.refresh_token) : null };
}
async function youtubeToken(env, connectionId, ownerUserId) {
  const row = await youtubeConnection(env, connectionId, ownerUserId);
  const exp = Number(row.expires_at) || Date.parse(row.expires_at) || 0;
  if (row.access_token && exp > Date.now() + 60000) return row.access_token;
  if (!row.refresh_token) throw Object.assign(new Error('Token YouTube kedaluwarsa dan tidak ada refresh token, hubungkan ulang di /auth/youtube/start'), { code: 'needs_reauth' });
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw Object.assign(new Error('GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET belum dikonfigurasi di Worker'), { code: 'needs_reauth' });
  const res = await fetch('https://oauth2.googleapis.com/token', { redirect:'error', method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: row.refresh_token, grant_type: 'refresh_token' }) });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) throw Object.assign(new Error(reconnectMessage), { code: 'needs_reauth' });
  await env.DB.prepare(`UPDATE connections SET access_token=?,refresh_token=coalesce(?,refresh_token),
    scope=coalesce(?,scope),expires_at=?,updated_at=? WHERE id=?`)
    .bind(await encryptTokenValue(env,data.access_token),await encryptTokenValue(env,data.refresh_token || row.refresh_token),
      grantList(data.scope).join(' ')||null,Date.now()+(data.expires_in||3600)*1000,now(),row.id).run();
  return data.access_token;
}
async function ytGet(path, token) {
  const res = await fetch('https://www.googleapis.com/youtube/v3/' + path, { headers: { authorization: 'Bearer ' + token } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw platformError(data.error?.message || ('YouTube API ' + res.status), res.status);
  return data;
}
async function youtubeContext(env, destinationId, ownerUserId) {
  if (destinationId) {
    const dest = await env.DB.prepare("SELECT * FROM destinations WHERE id = ? AND platform = 'youtube'").bind(destinationId).first().catch(() => null);
    if (!dest) throw platformError('Destination YouTube tidak ditemukan', 404);
    if (ownerUserId && dest.user_id && dest.user_id !== ownerUserId) throw platformError('Destination YouTube ini milik user lain', 403);
    return { destination: dest, token: await youtubeToken(env, dest.connection_id || null, ownerUserId) };
  }
  return { destination: null, token: await youtubeToken(env, null, ownerUserId) };
}
async function syncYoutubeDestination(env, opts = {}) {
  const token = opts.accessToken || await youtubeToken(env, opts.connectionId, opts.ownerUserId);
  const data = await ytGet('channels?part=snippet,statistics,contentDetails&mine=true', token);
  const ch = (data.items || [])[0];
  if (!ch) throw platformError('Akun Google ini tidak punya channel YouTube', 400);
  try { await env.DB.prepare('ALTER TABLE destinations ADD COLUMN metadata TEXT').run(); } catch (e) {}
  const metadata = JSON.stringify({ title: ch.snippet?.title || null, custom_url: ch.snippet?.customUrl || null, thumbnail_url: ch.snippet?.thumbnails?.default?.url || null, subscriber_count: ch.statistics?.subscriberCount ?? null, video_count: ch.statistics?.videoCount ?? null, view_count: ch.statistics?.viewCount ?? null, uploads_playlist: ch.contentDetails?.relatedPlaylists?.uploads || null });
  const name = ch.snippet?.title || 'YouTube';
  const saved = await upsertDestination(env, { platform: 'youtube', name, chat_id: ch.id, username: ch.snippet?.customUrl || null, metadata: JSON.parse(metadata) }, opts);
  if (opts.connectionId) await env.DB.prepare('UPDATE connections SET open_id = ? WHERE id = ?').bind(ch.id, opts.connectionId).run().catch(() => {});
  return [saved];
}
async function youtubeUpload(env, post, text, destination) {
  if (!post.media_url) throw platformError('YouTube butuh media_url video publik', 400);
  const token = await youtubeToken(env, destination?.connection_id, destination?.user_id || null);
  const media = await fetchPublicHttps(post.media_url, { timeoutMs: 60000 });
  if (!media.ok) throw platformError('Video media_url tidak bisa diambil: HTTP ' + media.status, 400);
  const declaredLen = Number(media.headers.get('content-length')) || 0;
  if (declaredLen > 512 * 1024 * 1024) throw platformError('Video terlalu besar untuk upload lewat Worker (maks 512 MB)', 400);
  // Stream langsung bila panjang diketahui agar video besar tidak memenuhi
  // memori Worker; bila tidak, buffer dengan batas yang sama.
  const bytes = declaredLen ? null : await media.arrayBuffer();
  if (bytes && bytes.byteLength > 512 * 1024 * 1024) throw platformError('Video terlalu besar untuk upload lewat Worker (maks 512 MB)', 400);
  const uploadLen = declaredLen || bytes.byteLength;
  const lines = String(text || '').split('\n').filter(Boolean);
  const title = String(post.options?.title || post.title || lines[0] || 'Video BeresKonten').replace(/[<>]/g, '').trim().slice(0, 100) || 'Video BeresKonten';
  const privacy = ['public', 'unlisted', 'private'].includes(post.options?.privacy) ? post.options.privacy : ['public', 'unlisted', 'private'].includes(post.privacy_status) ? post.privacy_status : (['public', 'unlisted', 'private'].includes(env.YOUTUBE_PRIVACY_STATUS) ? env.YOUTUBE_PRIVACY_STATUS : 'public');
  const status = { privacyStatus: privacy, selfDeclaredMadeForKids: post.options?.made_for_kids === true || post.made_for_kids === true };
  if (post.scheduled_at && Date.parse(post.scheduled_at) > Date.now() + 60000) { status.privacyStatus = 'private'; status.publishAt = new Date(post.scheduled_at).toISOString(); }
  const tags = Array.isArray(post.tags) ? post.tags.map((t) => String(t).slice(0, 100)).filter(Boolean).slice(0, 30) : undefined;
  const notify = post.notify_subscribers === false ? '&notifySubscribers=false' : '';
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status' + notify, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'x-upload-content-length': String(uploadLen), 'x-upload-content-type': media.headers.get('content-type') || 'video/*' }, body: JSON.stringify({ snippet: { title, description: String(post.options?.description || text || '').replace(/[<>]/g, '').slice(0, 5000), categoryId: String(post.category_id || '22'), tags }, status }) });
  const session = init.headers.get('location');
  if (!init.ok || !session) { const d = await init.json().catch(() => ({})); throw platformError(d.error?.message || ('Upload YouTube ditolak HTTP ' + init.status), init.status); }
  const put = await fetch(session, { method: 'PUT', headers: { 'content-type': media.headers.get('content-type') || 'video/*', 'content-length': String(uploadLen) }, body: bytes || media.body });
  const data = await put.json().catch(() => ({}));
  if (!put.ok || !data.id) throw platformError(data.error?.message || ('Upload YouTube gagal HTTP ' + put.status), put.status);
  return { provider_message_id: String(data.id) };
}

// State OAuth untuk percobaan connect-link (?connect_attempt=<id> dari
// /connect/<token>/start). Null bila alur biasa; 'invalid' bila percobaan
// tidak dikenal/kedaluwarsa/platform tidak cocok.
async function connectAttemptState(env, request, url, platform) {
  const attemptId = url.searchParams.get('connect_attempt');
  if (!attemptId) return null;
  const probe = new URL(url); probe.searchParams.set('state', 'bkcl_' + attemptId);
  const ctx = await connectContext(env, request, probe, platform);
  return ctx && !ctx.invalid ? 'bkcl_' + attemptId : 'invalid';
}
// State OAuth platform disimpan di cookie dan diverifikasi di callback
// (CSRF), sama seperti Google/YouTube/LinkedIn/Pinterest.
function oauthStateCookie(name, state, maxAge = 600) {
  return `${name}=${state}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
function oauthStateOk(request, name, url) {
  const cookie = (request.headers.get('cookie') || '')
    .match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'))?.[1];
  return Boolean(cookie) && cookie === url.searchParams.get('state');
}
const connectInvalidPage = () => new Response(connectPage({ error: 'Tautan sambung tidak valid, sudah dipakai, dicabut, atau kedaluwarsa. Minta tautan baru ke pengelola akunmu.' }), { status: 410, headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': CONNECT_COOKIE_CLEAR } });
// Selesai connect-link: kembali ke redirect_url klien bila originnya masih
// terdaftar, selain itu halaman selesai BeresKonten seperti biasa.
async function connectDoneResponse(env, ctx, platform, destinations, extraCookies = []) {
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8' });
  headers.append('set-cookie', CONNECT_COOKIE_CLEAR);
  for (const cookie of extraCookies) headers.append('set-cookie', cookie);
  const redirect = await connectRedirectUrl(env, ctx, { platform, destinations }).catch(() => null);
  if (redirect) {
    headers.set('location', redirect);
    headers.set('referrer-policy', 'no-referrer');
    return new Response(null, { status: 302, headers });
  }
  return new Response(connectPage({ link: { platform }, done: true, destinations }), { headers });
}
async function destinationByPlatform(env, platform, destinationId, ownerUserId = null, permission = null) {
  let d = null;
  if (destinationId) {
    d = await env.DB.prepare('SELECT * FROM destinations WHERE id = ? OR chat_id = ?')
      .bind(destinationId, destinationId).first().catch(() => null);
  } else if (ownerUserId) {
    // Tanpa destination_id: hanya destination milik pemanggil/workspace-nya,
    // tidak pernah destination pertama global milik orang lain.
    const ws = await accessibleWsIds(env, ownerUserId).catch(() => []);
    const ph = ws.map(() => '?').join(',') || "''";
    d = await env.DB.prepare(
      `SELECT * FROM destinations WHERE platform = ? AND (user_id = ? OR workspace_id IN (${ph})) ORDER BY created_at LIMIT 1`)
      .bind(platform, ownerUserId, ...ws).first().catch(() => null);
  }
  if (!d || d.platform !== platform) {
    throw needsReauth(platform + ' belum terhubung/sinkron untuk akun ini. Hubungkan akun lalu sinkronkan dulu.');
  }
  await assertDestinationOwned(env, d, ownerUserId);
  if (permission && !resourceAllowed(ownerUserId,await accessibleWorkspaces(env,{id:ownerUserId}),d,permission))
    throw Object.assign(new Error('Izin workspace tidak cukup.'),{status:403,code:'forbidden'});
  return d;
}
async function threadsContext(env, destinationId, ownerUserId = null, permission = null) {
  let destination = null;
  try { destination = await destinationByPlatform(env, 'threads', destinationId, ownerUserId, permission); }
  catch (e) { if (permission || destinationId || e.code === 'forbidden') throw e; }
  let conn = null;
  try { conn = await threadsConnection(env, destination?.connection_id, ownerUserId, destination); }
  catch (e) {
    if (env.THREADS_ACCESS_TOKEN && await envTokenAllowed(env, ownerUserId, destination)) {
      conn = { access_token: env.THREADS_ACCESS_TOKEN, open_id: null };
    } else throw e;
  }
  return { destination, userId: destination?.chat_id || conn.open_id || 'me', token: conn.access_token };
}
async function instagramContext(env, destinationId, ownerUserId = null, permission = null) {
  const destination = await destinationByPlatform(env, 'instagram', destinationId, ownerUserId, permission);
  let token = await metaConnectionToken(env, destination.connection_id, ownerUserId, destination);
  if (!token && env.INSTAGRAM_ACCESS_TOKEN
      && await envTokenAllowed(env, ownerUserId, destination)) token = env.INSTAGRAM_ACCESS_TOKEN;
  if (!token) throw needsReauth('Instagram belum disambungkan lewat Meta untuk akun ini');
  return { destination, igId: destination.chat_id, token };
}
const igGet = (path, token) => graphGet('https://graph.facebook.com/v21.0/' + path, token);
const thGet = (path, token) => graphGet('https://graph.threads.net/v1.0/' + path, token);

// --- Engagement terpadu (komentar + inbox DM) ------------------------------
// Sumber sinkronisasi hanya platform dengan API komentar/DM resmi yang
// sudah terhubung; platform lain dilaporkan jujur sebagai tidak didukung,
// bukan diisi data karangan.
async function engagementDestinations(env, userId, wsIds, platforms) {
  const ph = wsIds.map(() => '?').join(',') || "''";
  const { results } = await env.DB.prepare(
    `SELECT * FROM destinations WHERE platform IN (${platforms.map(() => '?').join(',')})
     AND (user_id = ? OR workspace_id IN (${ph})) ORDER BY platform, created_at`
  ).bind(...platforms, userId, ...wsIds).all().catch(() => ({ results: [] }));
  return results;
}

function commentSyncSources(env, userId, destinations) {
  return destinations.map((destination) => ({
    destination,
    load: async () => {
      if (destination.platform === 'facebook') {
        const { pageId, token, metaToken } = await facebookContext(env, destination.id, userId);
        const feed = await graphGetFallback(
          `https://graph.facebook.com/v21.0/${graphId(pageId)}/published_posts?fields=id,permalink_url,comments.limit(50){id,message,from{id,name},created_time,like_count,comment_count,is_hidden,permalink_url}&limit=25`,
          token, metaToken);
        const rows = [];
        for (const post of feed.data || []) for (const c of post.comments?.data || []) {
          rows.push({
            platform_comment_id: c.id, platform_post_id: post.id,
            author_platform_id: c.from?.id || null, author_name: c.from?.name || null,
            text: c.message ?? null, permalink: c.permalink_url || post.permalink_url || null,
            like_count: c.like_count ?? null, reply_count: c.comment_count ?? null,
            hidden: typeof c.is_hidden === 'boolean' ? c.is_hidden : null,
            platform_created_at: c.created_time || null,
          });
        }
        return rows;
      }
      if (destination.platform === 'instagram') {
        const { igId, token } = await instagramContext(env, destination.id, userId);
        const media = (await igGet(
          `${graphId(igId)}/media?fields=id,permalink,timestamp,comments_count&limit=25`, token)).data || [];
        const rows = [];
        for (const m of media) {
          const comments = (await igGet(
            `${graphId(m.id)}/comments?fields=id,text,username,timestamp,like_count,hidden,replies{id,username}&limit=50`,
            token)).data || [];
          for (const c of comments) rows.push({
            platform_comment_id: c.id, platform_post_id: m.id,
            author_username: c.username || null, text: c.text ?? null,
            permalink: m.permalink || null, like_count: c.like_count ?? null,
            reply_count: c.replies?.data?.length ?? null,
            hidden: typeof c.hidden === 'boolean' ? c.hidden : null,
            has_own_reply: Boolean(destination.username
              && (c.replies?.data || []).some((r) => r.username === destination.username)),
            platform_created_at: c.timestamp || null,
          });
        }
        return rows;
      }
      if (destination.platform === 'youtube') {
        const { token } = await youtubeContext(env, destination.id, userId);
        const channelId = destination.chat_id
          || (await ytGet('channels?part=id&mine=true', token)).items?.[0]?.id;
        if (!channelId) throw Object.assign(new Error('Channel YouTube tidak ditemukan'), { code: 'not_found', status: 404 });
        const d = await ytGet(
          `commentThreads?part=snippet,replies&allThreadsRelatedToChannelId=${encodeURIComponent(channelId)}&maxResults=50&order=time`,
          token);
        return (d.items || []).map((i) => {
          const top = i.snippet?.topLevelComment;
          const sn = top?.snippet || {};
          return {
            platform_comment_id: top?.id || i.id,
            platform_post_id: i.snippet?.videoId || null,
            author_platform_id: sn.authorChannelId?.value || null,
            author_name: sn.authorDisplayName || null,
            text: sn.textOriginal ?? sn.textDisplay ?? null,
            like_count: sn.likeCount ?? null,
            reply_count: i.snippet?.totalReplyCount ?? null,
            has_own_reply: (i.replies?.comments || [])
              .some((r) => r.snippet?.authorChannelId?.value === channelId),
            platform_created_at: sn.publishedAt || null,
          };
        });
      }
      if (destination.platform === 'threads') {
        const { userId: threadsUserId, token } = await threadsContext(env, destination.id, userId);
        const { results: delivered } = await env.DB.prepare(
          `SELECT provider_message_id, post_id FROM deliveries
           WHERE destination_id = ? AND status = 'published'
             AND provider_message_id IS NOT NULL
           ORDER BY published_at DESC LIMIT 25`
        ).bind(destination.id).all().catch(() => ({ results: [] }));
        const postIds = new Map((delivered || []).map((d) => [String(d.provider_message_id), d.post_id || null]));
        const own = await thGet(`${graphId(threadsUserId)}/threads?fields=id&limit=25`, token).catch(() => null);
        for (const post of own?.data || []) {
          if (!postIds.has(String(post.id))) postIds.set(String(post.id), null);
        }
        const rows = [];
        for (const [platformPostId, postId] of [...postIds].slice(0, 25)) {
          const replies = (await thGet(
            `${graphId(platformPostId)}/replies?fields=id,username,text,permalink,timestamp,hide_status,has_replies&limit=50`,
            token)).data || [];
          for (const r of replies) {
            if (destination.username && r.username === destination.username) continue;
            rows.push({
              platform_comment_id: r.id, platform_post_id: platformPostId,
              post_id: postId, author_username: r.username || null,
              text: r.text ?? null, permalink: r.permalink || null,
              hidden: r.hide_status ? r.hide_status === 'HIDDEN' : null,
              reply_count: r.has_replies ? null : 0,
              platform_created_at: r.timestamp || null,
            });
          }
        }
        return rows;
      }
      if (destination.platform === 'tiktok') {
        const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: userId, destination });
        if (!token) throw Object.assign(new Error('TikTok belum terhubung atau token kedaluwarsa'), { code: 'needs_reauth', status: 401 });
        const videos = await tiktokVideos(token, { limit: 10 });
        const rows = [];
        for (const video of videos.data || []) {
          if (!Number(video.comment_count)) continue;
          const result = await listTikTokBusinessComments(env, destination, { video_id: video.id, include_replies: true, limit: 30 });
          rows.push(...(result.normalized || normalizeTikTokBusinessComments(result.data, video.id)));
        }
        return rows;
      }
      if (destination.platform === 'linkedin') {
        // Hanya Page organisasi: komentar profil pribadi tidak dibuka
        // jalur resmi yang didukung. Post yang dibaca adalah post
        // BeresKonten yang terkonfirmasi tayang ke Page ini.
        if (!String(destination.chat_id || '').startsWith('urn:li:organization:')) {
          throw Object.assign(new Error('Komentar LinkedIn hanya didukung untuk Page organisasi (Community Management API), bukan profil pribadi'),
            { code: 'platform_not_supported', status: 422 });
        }
        const { results: delivered } = await env.DB.prepare(
          `SELECT provider_message_id, post_id FROM deliveries
           WHERE destination_id = ? AND status = 'published'
             AND provider_message_id IS NOT NULL
           ORDER BY published_at DESC LIMIT 25`
        ).bind(destination.id).all().catch(() => ({ results: [] }));
        const rows = [];
        for (const d of delivered) {
          const result = await linkedinOrganizationComments(env, destination, d.provider_message_id,
            { limit: 50, ownerUserId: userId });
          for (const c of result.data) {
            if (c.actor === destination.chat_id) continue;
            rows.push({
              platform_comment_id: c.id, platform_post_id: d.provider_message_id,
              post_id: d.post_id || null, author_platform_id: c.actor || null,
              text: c.text ?? null, like_count: c.like_count ?? null,
              reply_count: c.reply_count ?? null,
              platform_created_at: c.created_at || null,
            });
          }
        }
        return rows;
      }
      if (destination.platform === 'pinterest') {
        throw Object.assign(new Error('Pinterest API v5 tidak membuka komentar Pin untuk app ini; tidak ada jalur scraping'),
          { code: 'platform_not_supported', status: 422 });
      }
      if (destination.platform === 'x') {
        // Mention resmi X; read berbayar per resource dari kredit app.
        const mentions = await xMentions(env, destination, { limit: 25 }, userId);
        return mentions
          .filter((m) => String(m.author_id) !== String(destination.chat_id))
          .map((m) => ({
            platform_comment_id: m.id, platform_post_id: m.conversation_id || null,
            author_platform_id: m.author_id, author_username: m.author_username,
            author_name: m.author_name, text: m.text,
            permalink: m.author_username ? 'https://x.com/' + m.author_username + '/status/' + m.id : null,
            like_count: m.public_metrics?.like_count ?? null,
            reply_count: m.public_metrics?.reply_count ?? null,
            platform_created_at: m.created_at,
          }));
      }
      if (destination.platform === 'discord') {
        // Pesan channel yang content-nya benar-benar terbaca bot; tanpa
        // Message Content intent isi pesan orang lain dapat kosong.
        const messages = await discordMessages(env, destination, { limit: 50 }, userId);
        return messages
          .filter((m) => !m.author?.bot && m.content_available)
          .map((m) => ({
            platform_comment_id: m.id, platform_post_id: m.channel_id,
            author_platform_id: m.author?.id || null, author_username: m.author?.username || null,
            text: m.content,
            like_count: null,
            reply_count: null,
            platform_created_at: m.timestamp,
          }));
      }
      if (destination.platform === 'telegram') {
        throw Object.assign(
          new Error('Sinkronisasi komentar Telegram tidak disediakan Bot API: tidak ada history channel/group umum dan komentar channel hanya lewat discussion group terkait.'),
          { code: 'platform_not_supported', status: 422 });
      }
      throw Object.assign(
        new Error(`Sinkronisasi komentar ${destination.platform} belum didukung API resmi yang terhubung`),
        { code: 'platform_not_supported', status: 422 });
    },
  }));
}

function normalizeDmMessages(conv, destination) {
  return (conv.messages?.data || []).map((m) => {
    const fromId = m.from?.id || null;
    const own = destination.chat_id && fromId === destination.chat_id;
    const attachments = (m.attachments?.data || []).map((a) => ({
      type: a.mime_type || a.type || null,
      url: a.image_data?.url || a.file_url || a.video_data?.url || null,
    })).filter((a) => a.url || a.type);
    return {
      platform_message_id: m.id, direction: own ? 'out' : 'in',
      sender_platform_id: fromId,
      sender_name: m.from?.name || null, sender_username: m.from?.username || null,
      text: m.message ?? null, attachments,
      platform_created_at: m.created_time || null,
    };
  }).sort((a, b) => String(a.platform_created_at || '').localeCompare(String(b.platform_created_at || '')));
}

function conversationSyncSources(env, userId, destinations) {
  return destinations
    .filter((d) => d.platform === 'facebook' || d.platform === 'instagram')
    .map((destination) => ({
      destination,
      load: async () => {
        let conv;
        if (destination.platform === 'instagram') {
          const { igId, token } = await instagramContext(env, destination.id, userId);
          conv = await graphGet(
            `https://graph.facebook.com/v21.0/${graphId(igId)}/conversations?platform=instagram&fields=id,updated_time,participants,messages.limit(20){id,message,from{id,username},created_time,attachments}&limit=25`,
            token);
        } else {
          const { pageId, token, metaToken } = await facebookContext(env, destination.id, userId);
          conv = await graphGetFallback(
            `https://graph.facebook.com/v21.0/${graphId(pageId)}/conversations?fields=id,updated_time,participants,messages.limit(20){id,message,from{id,name},created_time,attachments}&limit=25`,
            token, metaToken);
        }
        return (conv.data || []).map((c) => {
          const participants = c.participants?.data || [];
          const contact = participants.find((p) => p.id !== destination.chat_id) || participants[0] || {};
          const messages = normalizeDmMessages(c, destination);
          return {
            platform_conversation_id: c.id,
            contact_platform_id: contact.id || null,
            contact_name: contact.name || null,
            contact_username: contact.username || null,
            platform_updated_at: c.updated_time || null,
            last_message_at: messages.at(-1)?.platform_created_at || c.updated_time || null,
            messages,
          };
        });
      },
    }));
}

async function dmPlatformAction(env, userId, conv, message, attachment = null) {
  if (!conv.contact_platform_id) {
    throw Object.assign(new Error('Kontak percakapan tidak punya id platform; DM tidak bisa dikirim'),
      { code: 'contact_missing', status: 422 });
  }
  if (conv.platform === 'instagram') {
    const { igId, token } = await instagramContext(env, conv.destination_id, userId);
    const r = await graphCall(`https://graph.facebook.com/v21.0/${graphId(igId)}/messages`, token,
      { recipient: { id: conv.contact_platform_id }, message: dmMessagePayload({ text: message, attachment }) });
    return { message_id: r.message_id || null };
  }
  if (conv.platform === 'facebook') {
    const { pageId, token } = await facebookContext(env, conv.destination_id, userId);
    const r = await graphCall(`https://graph.facebook.com/v21.0/${graphId(pageId)}/messages`, token,
      { recipient: { id: conv.contact_platform_id }, message: dmMessagePayload({ text: message, attachment }), messaging_type: 'RESPONSE' });
    return { message_id: r.message_id || null };
  }
  throw Object.assign(new Error(`DM ${conv.platform} belum didukung`), { code: 'platform_not_supported', status: 422 });
}


async function syncThreadsDestination(env, opts = {}) {
  if (!opts.accessToken && !opts.ownerUserId) throw needsReauth('Threads belum terhubung untuk akun ini. Buka /auth/threads/start dulu.');
  const conn = opts.accessToken ? { access_token: opts.accessToken } : await threadsConnection(env, opts.connectionId, opts.ownerUserId);
  const me = await threadsGet('me?fields=id,username,name,threads_profile_picture_url,threads_biography', conn.access_token);
  if (conn.id && conn.user_id===opts.ownerUserId && providerId(me.id)) {
    await env.DB.prepare("UPDATE connections SET open_id=? WHERE id=? AND platform='threads' AND user_id=? AND coalesce(open_id,'')=''")
      .bind(String(me.id),conn.id,conn.user_id).run();
    opts={...opts,connectionId:conn.id,workspaceId:conn.workspace_id};
  }
  const metadata = { name: me.name || null, biography: me.threads_biography || null, profile_picture_url: me.threads_profile_picture_url || null };
  const saved = await upsertDestination(env, { platform: 'threads', name: me.username ? '@' + me.username : 'Threads', chat_id: String(me.id), username: me.username || null, metadata }, opts);
  return [saved];
}
async function syncMetaDestinations(env, opts = {}) {
  if (!opts.accessToken && !opts.ownerUserId) throw needsReauth('Meta belum disambungkan untuk akun ini');
  const source = !opts.accessToken && await ownedConnection(env,'meta',opts);
  if (source?.id && source.user_id===opts.ownerUserId && source.access_token)
    opts={...opts,connectionId:source.id,workspaceId:source.workspace_id};
  const token = opts.accessToken || await metaConnectionToken(env, opts.connectionId, opts.ownerUserId);
  if (!token) { const err = new Error('Meta belum disambungkan'); err.code = 'needs_reauth'; throw err; }
  if (source?.id && source.access_token && !source.open_id && source.user_id===opts.ownerUserId) {
    const me = await graphGet('https://graph.facebook.com/v21.0/me?fields=id',token);
    if (!providerId(me.id)) throw needsReauth(reconnectMessage);
    await env.DB.prepare("UPDATE connections SET open_id=? WHERE id=? AND platform='meta' AND user_id=? AND coalesce(open_id,'')='' AND access_token=?")
      .bind(String(me.id),source.id,source.user_id,source.access_token).run();
  }
  const accounts = await graphGet('https://graph.facebook.com/v21.0/me/accounts?fields=id,name,username,about,category,link,website,followers_count,fan_count,picture{url},instagram_business_account{id,username,name,profile_picture_url,followers_count,media_count}&limit=100', token);
  const synced = [], batch=[];
  for (const page of accounts.data || []) {
    const items = [{ platform: 'facebook', name: page.name || 'Fanspage', chat_id: String(page.id), username: page.username || null, metadata: { about: page.about || null, category: page.category || null, link: page.link || null, website: page.website || null, followers_count: page.followers_count ?? null, fan_count: page.fan_count ?? null, picture_url: page.picture?.data?.url || null } }];
    const ig = page.instagram_business_account;
    if (ig?.id) items.push({ platform: 'instagram', name: ig.username ? '@' + ig.username : (page.name || 'Instagram'), chat_id: String(ig.id), username: ig.username || null, metadata: { name: ig.name || null, profile_picture_url: ig.profile_picture_url || null, followers_count: ig.followers_count ?? null, media_count: ig.media_count ?? null } });
    batch.push(...items);
  }
  // Check the whole grant before linking its first Page. INSERT also guards concurrent grants.
  const ids=batch.map(({platform,chat_id})=>({platform,chat_id}));
  const conflict=await env.DB.prepare(`SELECT 1 FROM destinations
    WHERE (platform,chat_id) IN (SELECT json_extract(value,'$.platform'),json_extract(value,'$.chat_id') FROM json_each(?))
    AND (user_id IS NOT ? OR workspace_id IS NOT ?) LIMIT 1`)
    .bind(JSON.stringify(ids),opts.ownerUserId || null,opts.workspaceId || null).first();
  if (conflict) throw tenantConflict();
  for (const item of batch) synced.push(await upsertDestination(env,item,opts));
  return synced;
}
function requireToken(env, names, label) {
  for (const name of names) if (env[name]) return env[name];
  const err = new Error(`${label} belum disambungkan (${names.join(' / ')} belum diset)`);
  err.code = 'needs_reauth';
  throw err;
}

// Fokus utama: TikTok + Meta (Instagram, Threads, Fanspage).
async function sendToPlatform(env, destination, post, text) {
  if (post.media_url) validatePublicHttpsUrl(post.media_url, 'media_url');
  if (post.link_url) validatePublicHttpsUrl(post.link_url, 'link_url');
  const externalId = destination.chat_id;
  if (destination.platform === 'facebook') {
    if (!externalId) throw platformError('chat_id Fanspage (Page ID) wajib diisi', 400);
    const token = await facebookPageToken(env, externalId, destination.connection_id, destination.user_id || null, destination);
    const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
    const plan = facebookPlan(media, text, { ...(post.options || {}),
      link_url: post.options?.link_url || post.link_url || undefined });
    let result;
    if (plan.kind === 'photos') {
      const attached = [];
      for (const item of plan.items) {
        const photo = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/photos`, token, { url: item.url, published: false });
        attached.push({ media_fbid: String(photo.id) });
      }
      result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/feed`, token,
        { ...plan.payload, attached_media: attached });
    } else if (plan.kind === 'photo') {
      result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/photos`, token, plan.payload);
    } else if (plan.kind === 'video') {
      result = await graphCall(`https://graph-video.facebook.com/v21.0/${graphId(externalId)}/videos`, token, plan.payload);
    } else if (plan.kind === 'reels') {
      const start = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/video_reels`, token,
        { upload_phase: 'start' });
      const videoId = start.video_id || start.id;
      const uploadUrl = start.upload_url;
      let uploadHost = null;
      try { uploadHost = new URL(uploadUrl).hostname; } catch {}
      if (!videoId || uploadHost !== 'rupload.facebook.com') {
        throw Object.assign(new Error('Sesi upload Reels Facebook tidak valid dari Meta'), { code: 'unknown' });
      }
      const upload = await fetch(uploadUrl, { method: 'POST', redirect: 'error',
        headers: { authorization: `OAuth ${token}`, file_url: plan.item.url } })
        .catch(() => null);
      if (!upload) throw Object.assign(new Error('Upload Reels Facebook tidak terjangkau'), { code: 'unknown' });
      const uploadBody = await upload.json().catch(() => ({}));
      if (!upload.ok || uploadBody.error) {
        throw platformError(uploadBody.error?.message || `Upload Reels Facebook gagal HTTP ${upload.status}`,
          upload.status, upload.headers, uploadBody.error?.code);
      }
      result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/video_reels`, token,
        { upload_phase: 'finish', video_id: String(videoId), video_state: 'PUBLISHED', ...plan.payload });
      return { provider_message_id: String(result.video_id || videoId) };
    } else {
      result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/feed`, token, plan.payload);
    }
    return { provider_message_id: String(result.post_id || result.id) };
  }
  if (destination.platform === 'instagram') {
    let token = await metaConnectionToken(env, destination.connection_id, destination.user_id || null, destination);
    if (!token && env.INSTAGRAM_ACCESS_TOKEN && await envTokenAllowed(env, destination.user_id || null, destination)) token = env.INSTAGRAM_ACCESS_TOKEN;
    if (!token) { const err = new Error('Instagram belum disambungkan lewat Meta'); err.code = 'needs_reauth'; throw err; }
    if (!externalId) throw platformError('chat_id Instagram (IG User ID) wajib diisi', 400);
    const media = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
    if (!media.length) throw platformError('Instagram butuh media_url (foto/video publik)', 400);
    const plan = instagramPlan(media, text, post.options || {});
    const waitContainer = async (id) => {
      for (let i = 0; i < 20; i++) {
        const st = await graphGet(`https://graph.facebook.com/v21.0/${graphId(id)}?fields=status_code,status`, token).catch(() => null);
        if (!st || st.status_code === 'FINISHED') return;
        if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') {
          throw platformError('Container Instagram gagal diproses Meta: ' + (st.status || st.status_code), 400);
        }
        await new Promise(r => setTimeout(r, 3000));
      }
      throw Object.assign(new Error('Container Instagram belum selesai diproses Meta; status terbit belum pasti'),
        { code: 'unknown' });
    };
    const children = [];
    for (const childPayload of plan.childPayloads) {
      const child = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/media`, token, childPayload);
      await waitContainer(child.id);
      children.push(String(child.id));
    }
    const container = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/media`, token,
      { ...plan.parentPayload, ...(children.length ? { children } : {}) });
    await waitContainer(container.id);
    const published = await graphCall(`https://graph.facebook.com/v21.0/${graphId(externalId)}/media_publish`, token, { creation_id: container.id });
    return { provider_message_id: String(published.id) };
  }
  if (destination.platform === 'threads') {
    let token = await connectionToken(env, 'threads', { connectionId: destination.connection_id, ownerUserId: destination.user_id || null, destination });
    if (!token && env.THREADS_ACCESS_TOKEN && await envTokenAllowed(env, destination.user_id || null, destination)) token = env.THREADS_ACCESS_TOKEN;
    if (!token) { const err = new Error('Threads belum disambungkan, buka /auth/threads/start'); err.code = 'needs_reauth'; throw err; }
    if (!externalId) throw platformError('chat_id Threads (Threads User ID) wajib diisi', 400);
    const waitContainer = async (id) => {
      await new Promise(r => setTimeout(r, 30000));
      for (let i = 0; i < 12; i++) {
        const st = await graphGet(`https://graph.threads.net/v1.0/${graphId(id)}?fields=status,error_message`, token).catch(() => null);
        if (!st || st.status === 'FINISHED') return;
        if (st.status === 'ERROR' || st.status === 'EXPIRED') throw platformError('Container Threads gagal: ' + (st.error_message || st.status), 400);
        await new Promise(r => setTimeout(r, 5000));
      }
      throw Object.assign(new Error('Container Threads belum selesai diproses Meta; status terbit belum pasti'),
        { code: 'unknown' });
    };
    const publishThreadsPart = async (partText, media, replyToId = null, options = {}) => {
      const plan = threadsPlan(media, partText, options, replyToId);
      const children = [];
      for (const childPayload of plan.childPayloads) {
        const child = await graphCall(`https://graph.threads.net/v1.0/${graphId(externalId)}/threads`, token, childPayload);
        children.push(String(child.id));
      }
      const container = await graphCall(`https://graph.threads.net/v1.0/${graphId(externalId)}/threads`, token,
        { ...plan.parentPayload, ...(children.length ? { children } : {}) });
      await waitContainer(container.id);
      const published = await graphCall(`https://graph.threads.net/v1.0/${graphId(externalId)}/threads_publish`, token, { creation_id: container.id });
      return String(published.id);
    };
    const rootMedia = post.media_items?.length ? post.media_items : (post.media_url ? [{ url: post.media_url }] : []);
    let lastId = await publishThreadsPart(text, rootMedia, null, post.options || {});
    const rootId = lastId;
    for (const part of post.thread_parts || []) {
      lastId = await publishThreadsPart(part.text || '', part.media_items || [], lastId);
    }
    return { provider_message_id: rootId };
  }
  if (destination.platform === 'tiktok') {
    let token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: destination.user_id || null, destination });
    if (!token && env.TIKTOK_ACCESS_TOKEN && await envTokenAllowed(env, destination.user_id || null, destination)) token = env.TIKTOK_ACCESS_TOKEN;
    if (!token) {
      const err = new Error('TikTok belum disambungkan, buka /auth/tiktok/start untuk otorisasi');
      err.code = 'needs_reauth';
      throw err;
    }
    if (!post.media_url) throw platformError('TikTok butuh media_url publik', 400);
    const media = post.media_items?.length ? post.media_items : [{ url: post.media_url }];
    const isVideo = post.options?.media_type === 'video' || media[0].type === 'video'
      || /\.(mp4|mov|webm)(?:\?|$)/i.test(media[0].url);
    if (isVideo && media.length > 1) throw platformError('TikTok video hanya menerima satu file per post', 422);
    const mode = post.options?.post_mode || post.post_mode || 'DIRECT_POST';
    if (post.options?.music_usage_confirmed !== true) {
      throw platformError('Konfirmasi Music Usage Confirmation TikTok wajib dipilih pemilik akun sebelum posting.', 422);
    }
    let creator = null;
    if (mode === 'DIRECT_POST' || !isVideo) {
      creator = await tiktokCreatorInfo(token).catch((e) => { throw platformError(e.message, e.status || 502); });
    }
    const privacyLevel = post.options?.privacy_level;
    if (!privacyLevel && (mode === 'DIRECT_POST' || !isVideo)) {
      throw platformError('Pilih privasi TikTok dari creator-info; tidak ada pilihan bawaan.', 422);
    }
    if (creator && creator.privacy_level_options.length && !creator.privacy_level_options.includes(privacyLevel)) {
      throw platformError('Privasi TikTok tidak tersedia untuk akun ini; pilih dari creator-info.', 422);
    }
    if ((post.options?.brand_content_toggle || post.options?.brand_organic_toggle) && privacyLevel === 'SELF_ONLY') {
      throw platformError('Konten komersial TikTok tidak boleh privat SELF_ONLY.', 422);
    }
    const postInfo = {
      privacy_level: privacyLevel,
      disable_comment: creator?.comment_disabled || post.options?.disable_comment === true,
      disable_duet: creator?.duet_disabled || post.options?.disable_duet === true,
      disable_stitch: creator?.stitch_disabled || post.options?.disable_stitch === true,
      brand_content_toggle: post.options?.brand_content_toggle === true,
      brand_organic_toggle: post.options?.brand_organic_toggle === true,
      is_aigc: post.options?.is_aigc === true,
    };
    const result = isVideo
      ? await graphCall(mode === 'MEDIA_UPLOAD'
          ? 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/'
          : 'https://open.tiktokapis.com/v2/post/publish/video/init/', token, {
          ...(mode === 'DIRECT_POST' ? { post_info: { ...postInfo,
            title: (() => { const v=String(post.options?.title || text); if (v.length > 2200) throw platformError('Caption video TikTok maksimal 2200 karakter.',422); return v; })(),
            video_cover_timestamp_ms: post.options?.video_cover_timestamp_ms || 0 } } : {}),
          source_info: { source: 'PULL_FROM_URL', video_url: media[0].url },
        })
      : await graphCall('https://open.tiktokapis.com/v2/post/publish/content/init/', token, {
          post_info: { ...postInfo,
            title: (() => { const v=String(post.options?.title || ''); if (v.length > 90) throw platformError('Judul foto TikTok maksimal 90 karakter.',422); return v; })(),
            description: (() => { const v=String(post.options?.description || text); if (v.length > 4000) throw platformError('Deskripsi foto TikTok maksimal 4000 karakter.',422); return v; })(),
            ...(mode === 'DIRECT_POST' ? { auto_add_music: post.options?.auto_add_music === true } : {}) },
          source_info: { source: 'PULL_FROM_URL', photo_cover_index: Math.min(post.options?.photo_cover_index || 0, media.length - 1), photo_images: media.map((item) => item.url) },
          post_mode: mode,
          media_type: 'PHOTO',
        });
    if (result.error?.code && result.error.code !== 'ok') throw platformError(result.error.message || 'TikTok menolak posting', 400);
    if (!result.data?.publish_id) throw Object.assign(new Error('Status TikTok belum pasti.'),{code:'unknown'});
    return { provider_message_id: String(result.data.publish_id), provider_status: 'PROCESSING_UPLOAD', delivery_status: 'publishing' };
  }
  if (destination.platform === 'youtube') return youtubeUpload(env, post, text, destination);
  if (destination.platform === 'linkedin') return linkedinPost(env, destination, post, text);
  if (destination.platform === 'pinterest') return pinterestPost(env, destination, post, text);
  if (destination.platform === 'telegram') return telegramPost(env, destination, post, text);
  if (destination.platform === 'x') return xPost(env, destination, post, text);
  if (destination.platform === 'discord') return discordPost(env, destination, post, text);
  const err = new Error(`Platform ${destination.platform} belum otomatis`);
  err.code = 'manual';
  throw err;
}

async function refreshPostStatus(env, postId) {
  await env.DB.prepare(`UPDATE posts SET status=${parentStatus},updated_at=?
    WHERE id=? AND status!='cancelled' AND EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id)`)
    .bind(now(),postId).run();
}

export async function attemptDelivery(env, delivery) {
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(delivery.post_id).first();
  const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(delivery.destination_id).first();
  // Akun nonaktif: post terjadwal ditahan (status delivery tidak diubah),
  // bukan diterbitkan dan bukan digagalkan. Aktif lagi = cron meneruskan.
  if (post && await postOwnerDisabled(env, post).catch(() => true)) return false;
  if (destination && await isAccountPlanSuspended(env, destination).catch(() => false)) return false;
  // Klaim atomik: hanya satu proses (cron/publish-now/retry bersamaan)
  // yang menang. Lease kedaluwarsa memerlukan rekonsiliasi, bukan klaim ulang.
  // Semua transisi akhir wajib token
  // klaim yang sama, jadi worker basi tidak menimpa status yang lebih baru.
  const claimToken = crypto.randomUUID();
  const ts = now();
  const claim = await env.DB.prepare(
    `UPDATE deliveries SET status = 'sending', claim_token = ?,
       claim_expires_at = ?, updated_at = ?
      WHERE id = ? AND post_id=? AND destination_id=? AND updated_at IS ?
        AND ((status = 'scheduled' AND scheduled_at <= ?)
        OR (status = 'retry_wait' AND error='HTTP 429' AND next_attempt_at <= ?)
       ) AND COALESCE(attempts,0)<? AND COALESCE(attempts,0)=?`
  ).bind(claimToken, new Date(Date.now() + 30 * 60 * 1000).toISOString(), ts,
    delivery.id, delivery.post_id, delivery.destination_id, delivery.updated_at??null, ts, ts, MAX_RETRIES, delivery.attempts || 0).run();
  if ((claim?.meta?.changes ?? 0) !== 1) return false;
  const update = (fields) => {
    const keys = Object.keys(fields);
    return env.DB.prepare(
      `UPDATE deliveries SET ${keys.map((k) => `${k} = ?`).join(', ')},
         claim_token = NULL, claim_expires_at = NULL, updated_at = ?
        WHERE id = ? AND status = 'sending' AND claim_token = ?`)
      .bind(...keys.map((k) => fields[k]), now(), delivery.id, claimToken).run();
  };
  if (!post || !destination) {
    await update({ status: 'failed', error: 'Post atau destination sudah tidak ada' });
    if (post) await refreshPostStatus(env, post.id);
    return true;
  }
  if (post.expires_at && Date.now() > Date.parse(post.expires_at)) {
    await update({ status: 'expired', error: 'Promo sudah kedaluwarsa sebelum tayang' });
    await refreshPostStatus(env, post.id);
    return true;
  }
  if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) {
    await update({ status: 'action_required', error: null });
    await refreshPostStatus(env, post.id);
    return true;
  }
  const attempts = (delivery.attempts || 0) + 1;
  const reserved = await env.DB.prepare(
    `UPDATE deliveries SET attempts = coalesce(attempts,0) + 1, updated_at = ?
      WHERE id = ? AND status = 'sending' AND claim_token = ? AND claim_expires_at>? AND coalesce(attempts,0)=?`
  ).bind(now(), delivery.id, claimToken, now(),attempts-1).run();
  if (reserved.meta?.changes!==1) return false;
  let confirmed=false;
  try {
    const variants = JSON.parse(post.caption_variants || '{}');
    const text = variants[destination.id] || post.text;
    await guardPublishing(env.DB,destination);
    const active=await env.DB.prepare("SELECT 1 FROM deliveries WHERE id=? AND status='sending' AND claim_token=? AND claim_expires_at>?").bind(delivery.id,claimToken,now()).first();
    if (!active) return false;
    const effective = effectivePostContent(post, destination.id);
    const result = await sendToPlatform(env, destination, { ...post, ...effective }, text);
    if (!result?.provider_message_id || ['undefined','null','false','0','NaN'].includes(String(result.provider_message_id).trim())) throw new Error('Konfirmasi belum tersedia');
    confirmed=true;
    const time=now();
    const saved=await update({status:result.delivery_status || 'published',error:null,provider_message_id:result.provider_message_id,
      provider_status:result.provider_status || null,provider_post_id:result.provider_post_id || null,
      provider_checked_at:result.provider_status ? time : null,
      published_at:result.delivery_status === 'publishing' ? null : time});
    // A late receipt after quarantine belongs only to this exact attempt. Do not send again.
    if (saved.meta?.changes===0 && ['facebook','instagram','threads','telegram','youtube','linkedin','pinterest','tiktok','x','discord'].includes(destination.platform)) {
      await env.DB.prepare(`UPDATE deliveries SET provider_message_id=?,provider_status=?,provider_post_id=?,provider_checked_at=?,status=?,published_at=?,updated_at=?
        WHERE id=? AND post_id=? AND destination_id=? AND status='unknown' AND attempts=?
        AND claim_token IS NULL AND provider_message_id IS NULL AND published_at IS NULL`)
        .bind(result.provider_message_id,result.provider_status || null,result.provider_post_id || null,
          result.provider_status ? time : null,result.delivery_status || 'published',
          result.delivery_status === 'publishing' ? null : time,time,
          delivery.id,post.id,destination.id,attempts).run();
    }
  } catch (err) {
    if (confirmed) throw new Error('Konfirmasi tayang belum tercatat. Periksa platform.');
    if (err.partial && err.provider_message_id) {
      await update({ status:'failed', provider_message_id:String(err.provider_message_id),
        published_at:now(), error:String(err.message || 'Thread tayang sebagian').slice(0, 500) });
    }
    else if (err.code === 'needs_reauth') await update({ status:'needs_reauth',error:'Periksa izin dan hubungkan ulang akun sosial.' });
    else if ((err.status===429 || err.code==='rate_limited') && attempts < MAX_RETRIES) {
      const delay = err.retryAfter ? err.retryAfter * 1000 : RETRY_DELAYS_MS[attempts - 1] || 600_000;
      await update({ status: 'retry_wait', error: 'HTTP 429', next_attempt_at: new Date(Date.now() + delay).toISOString() });
    } else if (err.status>=400 && err.status<500 && ![408,425].includes(err.status)) {
      await update({status:'failed',error:'Permintaan ditolak. Periksa konten dan izin platform.'});
    } else await update({status:'unknown',error:'Hasil belum pasti. Periksa platform sebelum tindakan lain.'});
  }
  await refreshPostStatus(env, post.id);
  return true;
}

// Migrasi plaintext lama -> enc:v1: untuk token koneksi + secret Shopee.
// Hanya jalan bila kunci ada; update bersyarat nilai lama agar tidak
// menimpa token yang baru saja di-refresh proses lain.
export async function migratePlaintextTokens(env) {
  if (!hasTokenEncryptionKey(env)) return 0;
  let migrated = 0;
  const { results } = await env.DB.prepare(
    `SELECT id, access_token, refresh_token FROM connections
      WHERE (access_token IS NOT NULL AND access_token != '' AND access_token NOT LIKE 'enc:v1:%')
         OR (refresh_token IS NOT NULL AND refresh_token != '' AND refresh_token NOT LIKE 'enc:v1:%')
      LIMIT 100`
  ).all().catch(() => ({ results: [] }));
  for (const row of results || []) {
    const sets = [];
    const binds = [];
    for (const col of ['access_token', 'refresh_token']) {
      if (row[col] && !isEncryptedToken(row[col])) {
        sets.push(`${col} = ?`);
        binds.push(await encryptTokenValue(env, row[col]));
      }
    }
    if (!sets.length) continue;
    const res = await env.DB.prepare(
      `UPDATE connections SET ${sets.join(', ')} WHERE id = ?
         AND COALESCE(access_token, '') = ? AND COALESCE(refresh_token, '') = ?`
    ).bind(...binds, row.id, row.access_token || '', row.refresh_token || '').run().catch(() => null);
    if ((res?.meta?.changes ?? 0) === 1) migrated++;
  }
  const shopee = await env.DB.prepare(
    `SELECT user_id, secret_encrypted FROM shopee_affiliate_credentials
      WHERE secret_encrypted IS NOT NULL AND secret_encrypted != ''
        AND secret_encrypted NOT LIKE 'enc:v1:%' LIMIT 100`
  ).all().catch(() => ({ results: [] }));
  for (const row of shopee.results || []) {
    const res = await env.DB.prepare(
      'UPDATE shopee_affiliate_credentials SET secret_encrypted = ? WHERE user_id = ? AND secret_encrypted = ?'
    ).bind(await encryptTokenValue(env, row.secret_encrypted), row.user_id, row.secret_encrypted)
      .run().catch(() => null);
    if ((res?.meta?.changes ?? 0) === 1) migrated++;
  }
  return migrated;
}


export async function reconcileTikTokDeliveries(env, { limit = 20 } = {}) {
  await ensurePostSchema(env).catch(() => {});
  const cutoff = new Date(Date.now() - 60000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT d.*, dest.connection_id, dest.user_id AS destination_user_id,
            dest.workspace_id AS destination_workspace_id, dest.chat_id
       FROM deliveries d JOIN destinations dest ON dest.id = d.destination_id
      WHERE dest.platform = 'tiktok' AND d.provider_message_id IS NOT NULL
        AND d.status IN ('publishing','published','unknown')
        AND COALESCE(d.provider_status,'') NOT IN ('PUBLISH_COMPLETE','SEND_TO_USER_INBOX','FAILED')
        AND (d.provider_checked_at IS NULL OR d.provider_checked_at <= ?)
      ORDER BY COALESCE(d.provider_checked_at,'') ASC, d.updated_at ASC LIMIT ?`
  ).bind(cutoff, Math.min(Math.max(Number(limit) || 20, 1), 50)).all().catch(() => ({ results: [] }));
  let checked = 0;
  for (const row of results || []) {
    const destination = { id: row.destination_id, platform: 'tiktok', connection_id: row.connection_id,
      user_id: row.destination_user_id, workspace_id: row.destination_workspace_id, chat_id: row.chat_id };
    const stamp = now();
    try {
      const token = await connectionToken(env, 'tiktok', { connectionId: row.connection_id,
        ownerUserId: row.destination_user_id || null, destination });
      if (!token) throw Object.assign(new Error('needs reauth'), { code: 'needs_reauth' });
      const status = await tiktokPublishStatus(token, row.provider_message_id);
      checked++;
      if (status.status === 'FAILED') {
        await env.DB.prepare(`UPDATE deliveries SET status='failed',provider_status='FAILED',provider_checked_at=?,
          error='TikTok melaporkan publish gagal. Periksa konten lalu retry.',updated_at=?
          WHERE id=? AND provider_message_id=? AND status IN ('publishing','published','unknown')`)
          .bind(stamp, stamp, row.id, row.provider_message_id).run();
      } else if (['PUBLISH_COMPLETE','SEND_TO_USER_INBOX'].includes(status.status)) {
        await env.DB.prepare(`UPDATE deliveries SET status='published',provider_status=?,provider_post_id=COALESCE(?,provider_post_id),
          provider_checked_at=?,published_at=COALESCE(published_at,?),error=NULL,updated_at=?
          WHERE id=? AND provider_message_id=? AND status IN ('publishing','published','unknown')`)
          .bind(status.status, status.platform_post_id || null, stamp, stamp, stamp, row.id, row.provider_message_id).run();
      } else {
        await env.DB.prepare(`UPDATE deliveries SET status=CASE WHEN status='unknown' THEN 'publishing' ELSE status END,
          provider_status=?,provider_post_id=COALESCE(?,provider_post_id),provider_checked_at=?,updated_at=?
          WHERE id=? AND provider_message_id=? AND status IN ('publishing','published','unknown')`)
          .bind(status.status || row.provider_status || 'PROCESSING_UPLOAD', status.platform_post_id || null,
            stamp, stamp, row.id, row.provider_message_id).run();
      }
    } catch {
      await env.DB.prepare('UPDATE deliveries SET provider_checked_at=? WHERE id=? AND provider_message_id=?')
        .bind(stamp, row.id, row.provider_message_id).run().catch(() => {});
    }
    await refreshPostStatus(env, row.post_id).catch(() => {});
  }
  return checked;
}

export async function runDueDeliveries(env) {
  const ts = now();
  await ensureAdminSchema(env).catch(() => {});
  await ensurePostSchema(env).catch(() => {});
  await reconcileTikTokDeliveries(env).catch(() => {});
  // Delivery milik akun nonaktif dilewati cron (ditahan), termasuk post
  // lama tanpa user_id yang pemilik workspace-nya nonaktif.
  // Retry lama tanpa bukti penolakan eksplisit harus diperiksa manual.
  // Klaim kedaluwarsa = hasil belum pasti: karantina unknown, jangan replay.
  await env.DB.prepare(`UPDATE deliveries SET status='unknown',error='Hasil belum pasti. Periksa platform sebelum tindakan lain.',claim_token=NULL,claim_expires_at=NULL,updated_at=? WHERE status='sending' AND claim_expires_at IS NOT NULL AND claim_expires_at<=?`).bind(ts,ts).run().catch(()=>{});
  await env.DB.prepare(`UPDATE automation_runs SET status='unknown',error='Hasil belum pasti. Periksa DM sebelum tindakan lain.' WHERE status='processing' AND created_at<=?`).bind(new Date(Date.now()-30*60000).toISOString()).run().catch(()=>{});
  const legacy="status='retry_wait' AND coalesce(error,'')!='HTTP 429' AND (next_attempt_at IS NULL OR next_attempt_at<=?)";
  // Both statements see the same bounded set before the delivery transition.
  const legacyBatch=`SELECT id FROM deliveries WHERE ${legacy} ORDER BY next_attempt_at,id LIMIT 50`;
  await env.DB.batch([
    env.DB.prepare(`UPDATE posts SET status='action_required',updated_at=? WHERE status!='cancelled'
      AND id IN (SELECT post_id FROM deliveries WHERE id IN (${legacyBatch}))`).bind(ts,ts),
    env.DB.prepare(`UPDATE deliveries SET status='unknown',error='Periksa hasil di platform',
      claim_token=NULL,claim_expires_at=NULL,
      updated_at=CASE WHEN provider_message_id IS NOT NULL AND published_at=updated_at THEN updated_at ELSE ? END
      WHERE id IN (${legacyBatch})`).bind(ts,ts)
  ]);
  const { results } = await env.DB.prepare(
    `SELECT d.* FROM deliveries d
     JOIN posts p ON p.id = d.post_id
     LEFT JOIN users u ON u.id = COALESCE(NULLIF(p.user_id, ''),
       (SELECT w.user_id FROM workspaces w WHERE w.id = p.workspace_id))
     WHERE ((d.status = 'scheduled' AND d.scheduled_at <= ?)
        OR (d.status = 'retry_wait' AND d.error='HTTP 429' AND d.next_attempt_at <= ?)
       ) AND COALESCE(d.attempts,0)<?
       AND COALESCE(u.status, 'active') != 'disabled'
     ORDER BY CASE WHEN d.status='retry_wait' THEN d.next_attempt_at ELSE d.scheduled_at END,d.id
     LIMIT 50`,
  ).bind(ts, ts, MAX_RETRIES).all();
  let attempted = 0;
  for (const delivery of results) { try { if (await attemptDelivery(env, delivery)) attempted++; } catch {} }
  return attempted;
}

export async function schedulePost(env, post, scheduledAt) {
  await ensurePostSchema(env);
  const freshPost = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first().catch(()=>null);
  const current = freshPost || post;
  if (['cancelled','published','expired'].includes(current.status)) {
    throw Object.assign(new Error('Post yang sudah dibatalkan, tayang, atau kedaluwarsa tidak bisa dijadwalkan lagi'),
      { status: 409, code: 'post_not_schedulable' });
  }
  post = current;
  for (const destinationId of JSON.parse(post.destination_ids)) {
    // Hidupkan delivery macet secara bersyarat status (tidak menyentuh
    // yang sedang 'sending'/'published'/'unknown'), atau sisipkan baru
    // hanya bila belum ada delivery aktif untuk pasangan ini. Dua
    // schedule bersamaan tidak membuat duplikat.
    const revived = await env.DB.prepare(
      `UPDATE deliveries SET status = 'scheduled', scheduled_at = ?,
         error = NULL, next_attempt_at = NULL, claim_token = NULL,
         claim_expires_at = NULL, provider_message_id = NULL,
         provider_status = NULL, provider_post_id = NULL,
         provider_checked_at = NULL, published_at = NULL, updated_at = ?
        WHERE post_id = ? AND destination_id = ?
          AND (status IN ('action_required', 'failed', 'needs_reauth', 'scheduled') OR (status='retry_wait' AND error='HTTP 429' AND next_attempt_at<=?))`
    ).bind(scheduledAt, now(), post.id, destinationId, now()).run();
    if ((revived?.meta?.changes ?? 0) >= 1) continue;
    await env.DB.prepare(
      `INSERT INTO deliveries (id, post_id, destination_id, status, scheduled_at, created_at, updated_at)
       SELECT ?, ?, ?, 'scheduled', ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM deliveries
          WHERE post_id = ? AND destination_id = ?)`
    ).bind(crypto.randomUUID(), post.id, destinationId, scheduledAt, now(), now(),
      post.id, destinationId).run().catch(() => {});
  }
  // Status jujur: hanya scheduled bila benar ada delivery scheduled;
  // unknown -> action_required, selain itu hitung dari delivery.
  const sched = await env.DB.prepare("SELECT COUNT(*) n FROM deliveries WHERE post_id=? AND status IN ('scheduled','retry_wait','sending')").bind(post.id).first().catch(()=>({n:0}));
  if (Number(sched?.n) > 0) {
    await env.DB.prepare("UPDATE posts SET status = CASE WHEN EXISTS(SELECT 1 FROM deliveries WHERE post_id=posts.id AND status='unknown') THEN 'action_required' ELSE 'scheduled' END, scheduled_at = ?, updated_at = ? WHERE id = ? AND status NOT IN ('cancelled','published','expired')")
      .bind(scheduledAt, now(), post.id).run();
  } else {
    await refreshPostStatus(env, post.id);
  }
  return env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
}

// DM balasan privat ke pengomentar (jalur resmi Meta untuk keyword -> DM).
async function sendCommentDm(env, rule, comment, text) {
  if (comment.platform === 'x' || comment.platform === 'discord') {
    const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?')
      .bind(comment.destination_id || rule.destination_id).first();
    if (!destination) throw Object.assign(new Error('Akun tujuan tidak ditemukan'), { code: 'not_found', status: 404 });
    const result = comment.platform === 'x'
      ? await xReply(env, destination, { text: rule.public_reply_text, replyToId: comment.id }, rule.user_id || null)
      : await discordReply(env, destination, { text: rule.public_reply_text, replyToId: comment.id }, rule.user_id || null);
    return { id: result.provider_message_id };
  }
  if (comment.platform === 'tiktok') {
    const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?')
      .bind(comment.destination_id || rule.destination_id).first();
    if (!destination) throw Object.assign(new Error('Akun TikTok tidak ditemukan'), { code: 'not_found', status: 404 });
    const result = await mutateTikTokBusinessComment(env, destination, 'reply', {
      video_id: comment.post_id, comment_id: comment.id, text: rule.public_reply_text,
    });
    return { id: result.data?.comment_id || result.data?.id || `tiktok-reply:${comment.id}` };
  }
  if (comment.platform === 'threads') {
    const { destination, userId, token } = await threadsContext(env, comment.destination_id || rule.destination_id, rule.user_id || null);
    const plan = threadsPlan([], text, {}, comment.id);
    const container = await graphCall(`https://graph.threads.net/v1.0/${graphId(userId)}/threads`, token, plan.parentPayload);
    await new Promise(r => setTimeout(r, 30000));
    for (let i = 0; i < 12; i++) {
      const st = await graphGet(`https://graph.threads.net/v1.0/${graphId(container.id)}?fields=status,error_message`, token).catch(() => null);
      if (!st || st.status === 'FINISHED') break;
      if (st.status === 'ERROR' || st.status === 'EXPIRED') throw platformError('Container balasan Threads gagal: ' + (st.error_message || st.status), 400);
      await new Promise(r => setTimeout(r, 5000));
    }
    const published = await graphCall(`https://graph.threads.net/v1.0/${graphId(userId)}/threads_publish`, token, { creation_id: container.id });
    return { id: String(published.id), destination_id: destination?.id || null };
  }
  if (comment.platform === 'youtube') {
    const { token } = await youtubeContext(env, comment.destination_id || rule.destination_id, rule.user_id || null);
    const res = await fetch('https://www.googleapis.com/youtube/v3/comments?part=snippet', {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ snippet: { parentId: comment.id, textOriginal: text } }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.id) throw platformError(data.error?.message || `Balas komentar YouTube gagal HTTP ${res.status} (butuh scope youtube.force-ssl)`, res.status);
    return { id: data.id };
  }
  if (comment.platform === 'instagram') {
    const { igId, token } = await instagramContext(env, comment.destination_id || rule.destination_id, rule.user_id || null);
    return graphCall(`https://graph.facebook.com/v21.0/${graphId(igId)}/messages`, token,
      { recipient: { comment_id: comment.id }, message: { text } });
  }
  const { token } = await facebookContext(env, comment.destination_id || rule.destination_id, rule.user_id || null);
  return graphCall(`https://graph.facebook.com/v21.0/${graphId(comment.id)}/private_replies`, token, { message: text });
}

async function replyPublicComment(env, rule, comment, text) {
  if (comment.platform === 'linkedin') {
    const destination = await ownedDestination(env, rule.user_id || null, comment.destination_id || rule.destination_id);
    if (!destination) throw Object.assign(new Error('Akun LinkedIn tidak ditemukan'), { code: 'not_found', status: 404 });
    const out = await linkedinOrganizationComment(env, destination, {
      postId: comment.post_id || comment.platform_post_id, text,
      parentCommentId: comment.id || null, ownerUserId: rule.user_id || null });
    return { id: out.comment_id };
  }
  if (['tiktok', 'threads', 'youtube', 'x', 'discord'].includes(comment.platform)) return sendCommentDm(env, rule, comment, text);
  if (comment.platform === 'instagram') {
    const { token } = await instagramContext(env, comment.destination_id || rule.destination_id, rule.user_id || null);
    return graphCall(`https://graph.facebook.com/v21.0/${graphId(comment.id)}/replies`, token, { message: text });
  }
  const { token } = await facebookContext(env, comment.destination_id || rule.destination_id, rule.user_id || null);
  return graphCall(`https://graph.facebook.com/v21.0/${graphId(comment.id)}/comments`, token, { message: text });
}

const automationCallbacks = (env) => [
  (rule, comment, text) => sendCommentDm(env, rule, comment, text),
  (rule, comment, text) => replyPublicComment(env, rule, comment, text),
];

// Polling cadangan webhook: hanya destination yang punya aturan aktif.
async function pollAutomations(env, { ownerUserId = null, platform = null, destinationId = null, limit = 10 } = {}) {
  await ensureAutomationSchema(env);
  const { results: rules } = await env.DB.prepare(
    'SELECT DISTINCT platform, destination_id, workspace_id, user_id FROM automations WHERE enabled = 1'
  ).all();
  const targets = new Map();
  for (const r of rules) {
    if (await automationAccountDisabled(env, r)) continue;
    if (platform && r.platform !== platform) continue;
    if (destinationId && r.destination_id && r.destination_id !== destinationId) continue;
    const key = r.destination_id || (r.platform + ':any');
    if (!targets.has(key)) targets.set(key, r);
  }
  if (destinationId && platform && !targets.size) targets.set(destinationId, { platform, destination_id: destinationId });
  const outcomes = []; let checked = 0; const errors = [];
  for (const target of targets.values()) {
    try {
      const comments = [];
      if (target.platform === 'instagram') {
        const { destination, igId, token } = await instagramContext(env, target.destination_id || destinationId, ownerUserId || target.user_id || null);
        const media = await graphGet(`https://graph.facebook.com/v21.0/${graphId(igId)}/media?fields=id&limit=${limit}`, token);
        for (const m of media.data || []) {
          const rows = await graphGet(`https://graph.facebook.com/v21.0/${graphId(m.id)}/comments?fields=id,text,username,timestamp,from{id,username}&limit=50`, token);
          for (const c of rows.data || []) comments.push({ id: c.id, text: c.text, platform: 'instagram', post_id: m.id, commenter_id: c.from?.id || c.username || null, commenter_name: c.username || c.from?.username || null, account_id: igId, destination_id: destination.id, workspace_id: destination.workspace_id || target.workspace_id || null, created_time: c.timestamp || null });
        }
      } else if (target.platform === 'tiktok') {
        const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?')
          .bind(target.destination_id || destinationId).first();
        if (!destination) throw Object.assign(new Error('Akun TikTok otomasi tidak ditemukan'), { code: 'not_found', status: 404 });
        const row = await getTikTokBusinessConnection(env, destination.id).catch(() => null);
        const status = tiktokBusinessStatus(env, row);
        if (!status.configured || !row) {
          outcomes.push({ platform: 'tiktok', destination_id: destination.id, status: 'skipped',
            code: status.configured ? 'tiktok_business_not_connected' : 'tiktok_business_not_configured',
            error: status.note || 'Sambungkan TikTok Business untuk otomasi komentar.' });
        } else {
          const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: ownerUserId || target.user_id || null, destination });
          const videos = token ? await tiktokVideos(token, { limit: Math.min(limit, 10) }) : { data: [] };
          for (const video of videos.data || []) {
            if (!Number(video.comment_count)) continue;
            const result = await listTikTokBusinessComments(env, destination, { video_id: video.id, include_replies: true, limit: 30 });
            for (const c of result.normalized || []) comments.push({
              id: c.platform_comment_id, text: c.text, platform: 'tiktok', post_id: video.id,
              commenter_id: c.author_platform_id, commenter_name: c.author_name,
              commenter_username: c.author_username, account_username: destination.username || null,
              destination_id: destination.id, workspace_id: destination.workspace_id || target.workspace_id || null,
              created_time: c.platform_created_at,
            });
          }
        }
      } else if (target.platform === 'threads') {
        const { destination, userId, token } = await threadsContext(env, target.destination_id || destinationId, ownerUserId || target.user_id || null);
        const posts = await thGet(`${graphId(userId)}/threads?fields=id,username&limit=${limit}`, token);
        for (const post of posts.data || []) {
          const rows = await thGet(`${graphId(post.id)}/replies?fields=id,username,text,timestamp&limit=50`, token);
          for (const c of rows.data || []) {
            if (destination?.username && c.username === destination.username) continue;
            comments.push({ id: c.id, text: c.text, platform: 'threads', post_id: post.id,
              commenter_id: c.username || null, commenter_name: c.username || null,
              commenter_username: c.username || null, account_username: destination?.username || null,
              destination_id: destination?.id || target.destination_id,
              workspace_id: destination?.workspace_id || target.workspace_id || null,
              created_time: c.timestamp || null });
          }
        }
      } else if (target.platform === 'youtube') {
        const { destination, token } = await youtubeContext(env, target.destination_id || destinationId, ownerUserId || target.user_id || null);
        const channelId = destination.chat_id
          || (await ytGet('channels?part=id&mine=true', token)).items?.[0]?.id;
        if (!channelId) throw Object.assign(new Error('Channel YouTube tidak ditemukan'), { code: 'not_found', status: 404 });
        const rows = await ytGet(`commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(channelId)}&maxResults=50&order=time`, token);
        for (const item of rows.items || []) {
          const top = item.snippet?.topLevelComment;
          const sn = top?.snippet || {};
          if (sn.authorChannelId?.value === channelId) continue;
          comments.push({ id: top?.id || item.id, text: sn.textOriginal ?? sn.textDisplay ?? null,
            platform: 'youtube', post_id: item.snippet?.videoId || null,
            commenter_id: sn.authorChannelId?.value || null, commenter_name: sn.authorDisplayName || null,
            account_id: channelId, destination_id: destination.id,
            workspace_id: destination.workspace_id || target.workspace_id || null,
            created_time: sn.publishedAt || null });
        }
      } else if (target.platform === 'x') {
        const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?')
          .bind(target.destination_id || destinationId).first();
        if (!destination) throw Object.assign(new Error('Akun X otomasi tidak ditemukan'), { code: 'not_found', status: 404 });
        if (!xConfigured(env)) {
          outcomes.push({ platform: 'x', destination_id: destination.id, status: 'skipped', code: 'platform_not_configured', error: 'X belum dikonfigurasi (X_CLIENT_ID kosong).' });
        } else {
          // Membaca mention X berbayar per resource; hanya destination
          // dengan aturan aktif yang dipolling.
          for (const m of await xMentions(env, destination, { limit: Math.min(Math.max(limit, 5), 25) }, ownerUserId || target.user_id || null)) {
            comments.push({ id: m.id, text: m.text, platform: 'x', post_id: m.conversation_id || null,
              commenter_id: m.author_id, commenter_username: m.author_username, commenter_name: m.author_name,
              account_id: destination.chat_id, account_username: destination.username || null,
              destination_id: destination.id, workspace_id: destination.workspace_id || target.workspace_id || null,
              created_time: m.created_at });
          }
        }
      } else if (target.platform === 'discord') {
        const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?')
          .bind(target.destination_id || destinationId).first();
        if (!destination) throw Object.assign(new Error('Channel Discord otomasi tidak ditemukan'), { code: 'not_found', status: 404 });
        if (!discordConfigured(env)) {
          outcomes.push({ platform: 'discord', destination_id: destination.id, status: 'skipped', code: 'platform_not_configured', error: 'Discord belum dikonfigurasi (app/bot kosong).' });
        } else {
          for (const m of await discordMessages(env, destination, { limit: Math.min(limit, 50) }, ownerUserId || target.user_id || null)) {
            if (m.author?.bot || !m.content_available) continue;
            comments.push({ id: m.id, text: m.content, platform: 'discord', post_id: m.channel_id,
              commenter_id: m.author?.id || null, commenter_username: m.author?.username || null,
              destination_id: destination.id, workspace_id: destination.workspace_id || target.workspace_id || null,
              created_time: m.timestamp });
          }
        }
      } else if (target.platform === 'facebook') {
        const { destination, pageId, token, metaToken } = await facebookContext(env, target.destination_id || destinationId, ownerUserId || target.user_id || null);
        const feed = await graphGetFallback(`https://graph.facebook.com/v21.0/${graphId(pageId)}/published_posts?fields=id,comments.limit(50){id,message,created_time,from{id,name}}&limit=${limit}`, token, metaToken);
        for (const post of feed.data || []) for (const c of post.comments?.data || []) {
          comments.push({ id: c.id, text: c.message, platform: 'facebook', post_id: post.id, commenter_id: c.from?.id || null, commenter_name: c.from?.name || null, account_id: pageId, destination_id: destination.id, workspace_id: destination.workspace_id || target.workspace_id || null, created_time: c.created_time || null });
        }
      }
      checked += comments.length;
      for (const comment of comments) outcomes.push(...await processComment(env, comment, ...automationCallbacks(env)));
    } catch (err) { errors.push({ platform: target.platform, destination_id: target.destination_id || null, error: err.message }); }
  }
  return { checked_comments: checked, outcomes, errors };
}

async function routeActorId(env, request) {
  const sessionUser = new URL(request.url).pathname.startsWith('/v1/') ? null : await currentUser(env, request).catch(() => null);
  if (sessionUser?.id) return sessionUser.id;
  const auth = request.headers.get('authorization') || '';
  const key = auth.replace(/^Bearer\s+/i, '').trim();
  if (!key) return null;
  const row = await env.DB.prepare('SELECT user_id, revoked_at, expires_at FROM api_keys WHERE key_hash = ?')
    .bind(await sha256(key)).first().catch(() => null);
  if (!row?.user_id || row.revoked_at) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return null;
  return row.user_id;
}

async function workspaceRoleFor(env, userId, workspaceId) {
  if (!workspaceId || workspaceId === 'main') return 'owner';
  const ws = await env.DB.prepare('SELECT user_id FROM workspaces WHERE id = ?')
    .bind(workspaceId).first().catch(() => null);
  if (!ws) return null;
  if (ws.user_id === userId) return 'owner';
  const member = await env.DB.prepare(
    'SELECT role FROM workspace_members WHERE workspace_id = ? AND user_id = ?'
  ).bind(workspaceId, userId).first().catch(() => null);
  return member?.role || null;
}

async function enforceWorkspaceRoute(env, request, url, path) {
  const permission = permissionForRoute(request.method, path);
  if (!permission) return null;
  // Billing/API key adalah milik akun/workspace owner; route tanpa workspace
  // eksplisit tetap diperiksa modulnya. Gerbang ini fokus workspace bersama.
  let workspaceId = url.searchParams.get('workspace_id');
  let payload = {};
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
    const type = request.headers.get('content-type') || '';
    try {
      if (type.includes('application/json')) payload = await request.clone().json();
      else if (type.includes('form')) {
        const form = await request.clone().formData();
        payload = Object.fromEntries(form.entries());
      }
    } catch { payload = {}; }
    workspaceId = workspaceId || payload.workspace_id || payload.workspaceId || null;
  }
  const wsMatch = path.match(/^\/v1\/(?:workspaces|profiles)\/([^/]+)/);
  // Segmen profile/workspace boleh external_id milik pemilik; gerbang role
  // hanya untuk id workspace asli, external_id diperiksa modul owner-only.
  if (!workspaceId && wsMatch && wsMatch[1] !== 'main'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(wsMatch[1])) {
    workspaceId = decodeURIComponent(wsMatch[1]);
  }
  // Workspace resource dari DB otoritatif: workspace_id=main/sendiri dari
  // request tidak boleh melewati gerbang role resource bersama.
  for (const [pattern, table] of RESOURCE_TABLES) {
    const match = path.match(pattern);
    if (!match) continue;
    const resourceId = match[1] ? decodeURIComponent(match[1]) : (payload.id || payload.destination_id || null);
    if (!resourceId) break;
    const shop=table==='shopee_seller_shops';
    const row = await env.DB.prepare(`SELECT workspace_id, user_id FROM ${table} WHERE id = ?${shop?' OR shop_id = ?':''}`)
      .bind(...(shop?[resourceId,resourceId]:[resourceId])).first().catch(() => null);
    if (row?.workspace_id) workspaceId = row.workspace_id;
    break;
  }
  if (!workspaceId || workspaceId === 'main') return null;
  const userId = await routeActorId(env, request);
  if (!userId) return null; // auth route utama yang menolak 401
  const role = await workspaceRoleFor(env, userId, workspaceId);
  if (!role) return fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
  if (!canWorkspaceRole(role, permission)) {
    return fail(403, 'forbidden', `Role ${role} tidak boleh melakukan ${permission}`);
  }
  return null;
}

// Persist ownership with credentials in the same statement. Never leave an unowned token.
// TikTok reconnect memakai koneksi lama milik owner/workspace yang sama:
// token diperbarui di tempat, bukan baris duplikat yang bisa menabrak
// constraint unik atau meninggalkan koneksi yatim.
async function saveCallbackConnection(env, ctx, user, id, platform, access, refresh, external, scope, expiry, opts = {}) {
  const owner = ctx?.ownerUserId || user?.id;
  if (!owner || !access) throw Object.assign(new Error('Incomplete OAuth connection'), { code: 'connection_save_failed' });
  await ensureConnectLinkSchema(env);
  const identifier = platform === 'tiktok' ? 'external_id' : 'open_id';
  const stamp = now();
  // Enkripsi sebelum claim: kegagalan kunci tidak meninggalkan attempt
  // connect-link berstatus completing yang mengunci tautan.
  const encryptedAccess = await encryptTokenValue(env, access);
  const encryptedRefresh = refresh ? await encryptTokenValue(env, refresh) : null;
  if (ctx && !(await claimConnectAttempt(env, ctx))) throw Object.assign(new Error('Connect link no longer available'), { code: 'connect_link_unavailable', status: 409 });
  const scopeText = grantList(scope).join(' ') || null;
  if (opts.reuseExternal && external) {
    const workspaceId = ctx?.workspaceId || null;
    const existing = await env.DB.prepare(
      `SELECT id FROM connections WHERE platform = ? AND ${identifier} = ?
        AND user_id = ? AND COALESCE(workspace_id, '') = COALESCE(?, '')
       ORDER BY created_at LIMIT 1`)
      .bind(platform, external, owner, workspaceId).first().catch(() => null);
    if (existing?.id) {
      await env.DB.prepare(
        `UPDATE connections SET access_token = ?, refresh_token = COALESCE(?, refresh_token),
          scope = ?, expires_at = ?, updated_at = ?, connect_link_id = COALESCE(?, connect_link_id)
         WHERE id = ?`)
        .bind(encryptedAccess, encryptedRefresh, scopeText, expiry, stamp, ctx?.linkId || null, existing.id).run();
      return { id: existing.id, reused: true };
    }
  }
  await env.DB.prepare(`INSERT INTO connections
    (id,platform,access_token,refresh_token,${identifier},scope,expires_at,created_at,updated_at,user_id,workspace_id,connect_link_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(id,platform,encryptedAccess,encryptedRefresh,
      external,scopeText,expiry,stamp,stamp,owner,ctx?.workspaceId || null,ctx?.linkId || null).run();
  return { id, reused: false };
}

async function rollbackCallbackConnection(env, id) {
  const conn = await env.DB.prepare('SELECT created_at FROM connections WHERE id = ?').bind(id).first().catch(() => null);
  if (!conn) return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM destinations WHERE connection_id = ? AND created_at >= ?').bind(id, conn.created_at),
    env.DB.prepare('UPDATE destinations SET connection_id = NULL WHERE connection_id = ?').bind(id),
    env.DB.prepare('DELETE FROM connections WHERE id = ?').bind(id),
  ]).catch(() => {});
}
async function incompleteSync(env, ctx, id) {
  await rollbackCallbackConnection(env, id);
  await failConnectAttempt(env,ctx);
  return callbackFailure(409, 'sync_incomplete');
}

const callbackCookies = new Map([
  ['google','bk_oauth_state'], ['tiktok','bk_tt_state'], ['meta','bk_meta_state'],
  ['threads','bk_th_state'], ['youtube','bk_yt_state'], ['linkedin','bk_li_state'], ['pinterest','bk_pin_state'],
  ['x','bk_x_state'], ['discord','bk_dc_state']
]);

// Pesan kegagalan callback dibuat spesifik per penyebab yang bisa
// dibedakan server, tanpa pernah menampilkan nilai state/code/token atau
// teks error mentah dari platform.
const callbackFailureReasons = new Map(Object.entries({
  direct_open: 'Halaman callback ini dibuka langsung atau tautannya tidak lengkap, jadi tidak ada otorisasi yang bisa dikonfirmasi. Halaman ini bukan untuk dibuka manual; mulai penyambungan dari dasbor.',
  session_missing: 'Sesi penyambungan tidak ditemukan di browser ini. Penyebab tersering: proses dimulai di browser atau mode incognito lain, cookie dibersihkan, atau lebih dari 10 menit berlalu sejak tombol sambung ditekan. Mulai lagi dari dasbor di browser yang sama, lalu selesaikan tanpa berpindah browser.',
  session_mismatch: 'Sesi penyambungan tidak cocok dengan proses yang dimulai di browser ini, misalnya karena tautan lama dibuka lagi atau tab lain memulai proses baru. Gunakan proses penyambungan paling baru dari dasbor.',
  duplicate_state: 'Tautan callback tidak valid karena parameter sesi muncul lebih dari sekali. Mulai lagi dari dasbor dan jangan menyunting alamat callback.',
  invalid_method: 'Callback otorisasi hanya menerima pengalihan dari platform. Mulai penyambungan dari dasbor.',
  provider_denied: 'Otorisasi dibatalkan atau ditolak di halaman platform, jadi akun belum tersambung. Tidak ada yang tersimpan.',
  provider_error: 'Platform mengembalikan kesalahan saat otorisasi, jadi akun belum tersambung. Periksa akun yang dipilih di platform, lalu mulai lagi dari dasbor.',
  provider_no_code: 'Platform tidak mengirim kode otorisasi, jadi akun belum tersambung. Mulai lagi dari dasbor; jangan membuka alamat callback secara manual.',
  sync_incomplete: 'Otorisasi diterima, tetapi akun gagal disimpan atau diverifikasi, jadi sambungan dibatalkan agar tidak setengah jadi. Periksa daftar akun sosial sebelum mengulangi.',
  provider_unreachable: 'Platform tidak bisa dihubungi server BeresKonten saat menukar otorisasi, jadi akun belum tersimpan. Tunggu sebentar, periksa daftar akun sosial, lalu mulai proses baru dari dasbor bila akunnya belum ada.',
  token_storage_unavailable: 'Otorisasi diterima, tetapi penyimpanan aman token di server belum siap, jadi akun belum tersimpan. Ini bukan kesalahan akun platformmu; pengelola perlu memeriksa konfigurasi enkripsi token sebelum proses diulangi.',
  connection_save_failed: 'Otorisasi diterima, tetapi koneksi akun gagal disimpan di database BeresKonten, jadi sambungan belum terkonfirmasi dan tidak dibiarkan setengah jadi. Periksa daftar akun sosial; bila akunnya belum ada, pengelola perlu memeriksa log server sebelum proses diulangi.',
  connect_link_unavailable: 'Tautan sambung sudah dipakai, dicabut, atau kedaluwarsa saat otorisasi selesai, jadi akun belum disimpan lewat tautan ini. Minta tautan baru ke pengelola.',
  server_error: 'Terjadi kesalahan di server saat mengonfirmasi otorisasi. Periksa daftar akun sosial sebelum mengulangi, agar tidak menyambungkan akun yang sama dua kali.',
}));
function callbackFailure(status = 400, reason = null) {
  const detail = callbackFailureReasons.get(reason)
    || 'Periksa sesi dan akun tujuan sebelum mengulangi proses. Jika memakai tautan sambung, buka kembali tautan asli dari pengelola.';
  const html = legacyDocument('Otorisasi belum terkonfirmasi', `<p role="alert">${detail}</p>
    <a class="primary" href="/dashboard/accounts">Periksa akun sosial</a> <a href="/login">Masuk</a>`);
  return new Response(html, {status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store',
    'x-bereskonten-callback-reason': reason || 'unknown'}});
}
// Klasifikasi kegagalan simpan callback tanpa membocorkan pesan mentah
// database/platform. Kode aman dicatat ke error_logs untuk operator.
async function callbackSaveFailure(env, ctx, platform, err) {
  const rawCode = String(err?.code || '').toLowerCase();
  const reason = rawCode === 'connect_link_unavailable' ? 'connect_link_unavailable'
    : rawCode.startsWith('token_encryption_key_') ? 'token_storage_unavailable'
    : 'connection_save_failed';
  const status = reason === 'connect_link_unavailable' ? 409 : 502;
  await recordError(env, {
    message: 'Callback OAuth gagal menyimpan koneksi',
    code: reason, route: `/auth/${platform}/callback`, method: 'GET', status,
  }).catch(() => {});
  await failConnectAttempt(env, ctx);
  return callbackFailure(status, reason);
}
function callbackStateReason(request, cookie, url) {
  if (request.method !== 'GET') return 'invalid_method';
  const states = url.searchParams.getAll('state');
  if (states.length === 0) return 'direct_open';
  if (states.length > 1) return 'duplicate_state';
  const hasCookie = new RegExp('(?:^|;\\s*)' + cookie + '=[^;]+')
    .test(request.headers.get('cookie') || '');
  return hasCookie ? 'session_mismatch' : 'session_missing';
}

// Map fixed codes on both sides of the redirect. Never reflect query text or provider/DB exceptions.
const settingsErrors = new Map(Object.entries({
  workspace_not_found:'Workspace tidak ditemukan atau tidak dapat diakses.',
  invalid_expires_hours:'Masa berlaku tautan harus antara 1 dan 720 jam.',
  invalid_platform:'Pilih platform yang didukung.',
  connect_link_not_found:'Tautan tidak ditemukan. Muat ulang daftar.',
  invalid_email:'Periksa alamat email penerima.',
  already_member:'Pengguna sudah menjadi anggota workspace.',
  invalid_role:'Pilih peran yang tersedia.',
  session_expired:'Sesi berakhir. Masuk kembali sebelum menghubungkan Google.',
  google_conflict:'Akun Google sudah ditautkan ke akun lain.',
  weak_password:'Gunakan minimal 8 karakter.', password_mismatch:'Konfirmasi kata sandi tidak cocok.',
  wrong_current_password:'Kata sandi saat ini salah.', no_password:'Akun belum memiliki kata sandi.',
  password_conflict:'Kata sandi berubah. Masuk kembali.', invalid_name:'Nama wajib diisi.',
  invalid_timezone:'Periksa zona waktu.', invalid_posting_time:'Periksa format jam tayang.',
  too_many_posting_times:'Maksimal 12 jam tayang.', workspace_read_only:'Perlu akses pengelola workspace.'
}));

function accountNotice(url) {
  if (!url.searchParams.has('error')) return '';
  return settingsErrors.get(url.searchParams.get('error')) || 'Perubahan belum terkonfirmasi. Periksa daftar dan izin akun sebelum mengulangi.';
}

async function loadAttributions(env,owner,url) {
  await ensureMemberSchema(env);
  return referralPage(env.DB,owner,url.searchParams.get('before') || '');
}

async function handleRequestInner(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    const method = request.method;
    try {
      const privacyResponse = await metaPrivacy(request,env,path);
      if (privacyResponse) return privacyResponse;
      const roleDenied = await enforceWorkspaceRoute(env, request, url, path);
      if (roleDenied) return roleDenied;
      // CSRF + rate-limit SEBELUM handler dashboard/auth sensitif mana pun
      // (sebelumnya guard ini di bawah handler sehingga tak pernah jalan
      // untuk route yang return lebih dulu).
      if (method === 'POST' && (path.startsWith('/dashboard/') || path === '/dashboard'
          || path === '/invite/accept' || path === '/demo/publish'
          || path === '/account/delete' || path === '/welcome' || path === '/auth/telegram/connect')) {
        if (!(await csrfGuard(env, request, url))) return fail(403, 'csrf_failed', 'Permintaan ditolak: asal form tidak cocok. Muat ulang halaman lalu coba lagi.');
        const limited = await enforceRateLimit(env, request, { limit: 60, route: 'POST /dashboard/*' }).catch(() => null);
        if (limited) return limited;
      }
      if (method === 'POST' && ['/login', '/register', '/forgot-password', '/reset-password',
          '/check-email/resend', '/check-email/change', '/verify-email'].includes(path)) {
        const limited = await enforceRateLimit(env, request, { limit: 20, route: 'POST ' + path, failClosed: false }).catch(() => null);
        if (limited) return limited;
      }
      // Gerbang sesi utama: dashboard dan welcome HANYA untuk user login
      // Google/email dengan baris sesi valid di tabel sessions. Cookie
      // koneksi platform (bk_tiktok_conn, atau bk_session lama berisi ID
      // koneksi TikTok) tidak pernah membuka dashboard.
      if (path === '/invite' && method === 'GET') {
        return new Response(inviteDocument(), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      if (path === '/invite/accept' && method === 'POST') {
        const inviteUser = await currentUser(env, request).catch(() => null);
        if (!inviteUser) return fail(401, 'unauthorized', 'Masuk dulu dengan email yang diundang');
        const payload = await request.json().catch(() => ({}));
        try { return json(await acceptInvite(env, inviteUser, payload.token)); }
        catch (err) {
          if (err.status >= 400 && err.status < 500) return fail(err.status, err.code || 'invite_failed', 'Undangan tidak dapat diterima.');
          return fail(503, 'invite_failed', 'Periksa keanggotaan sebelum mencoba lagi.');
        }
      }

      if (path === '/admin') { const r = await handleAdmin(env, request, path); if (r) return r; }
      if (path === '/dashboard' || path.startsWith('/dashboard/') || path === '/welcome') {
        const gateUser = await currentUser(env, request);
        if (path === '/dashboard/integrations/agency') return dashboardAssets(env, request, gateUser, 'agency');
        if (path === '/dashboard/media/items') return dashboardAssets(env, request, gateUser, 'media');
        if (path === '/dashboard/integrations/webhooks') return dashboardHooks(env, request, gateUser);
        if (!gateUser) return new Response(null, { status: 302, headers: { location: '/login' } });
        if (path === '/dashboard/shopee-seller') {
          if (!gateUser.onboarded_at) return new Response(null, { status:302, headers:{ location:'/welcome' } });
          return dashboardSeller(env,request,gateUser,await accessibleWorkspaces(env,gateUser));
        }
        if (path === '/dashboard/billing/merchant-qr') {
          if (method !== 'GET') return fail(405,'method_not_allowed','Gunakan GET.');
          return merchantQr(env,gateUser.id,url.searchParams.get('invoice_id'));
        }
        // Auth entry views need only the existing gate decision, never dashboard data.
        if (method === 'HEAD' && path === '/dashboard') {
          return new Response(null, { status: 200, headers: { 'content-type':'text/html; charset=utf-8', 'cache-control':'private, no-store' } });
        }
        request.__bkUser = gateUser;
      }

      if (path === '/') return page('BeresKonten', '<p><strong>Konten tayang, urusan beres.</strong></p><p>BeresKonten adalah penjadwal dan penerbit konten untuk kreator affiliate, UMKM, dan freelancer Indonesia, dengan fokus TikTok, Instagram, Threads, dan Fanspage.</p><p><a href="/login">Masuk</a> · <a href="/privacy">Kebijakan Privasi</a> · <a href="/terms">Syarat Layanan</a></p>');

      if (path === '/docs' || path.startsWith('/docs/')) return docsPage(path.replace(/^\/docs\/?/, ''));
      if (path === '/docs-old') return page('Dokumentasi BeresKonten', `
        <p>Konten tayang, urusan beres. Dokumentasi ini milik BeresKonten sendiri.</p>
        <h2>Tipe akun</h2>
        <ul>
          <li><b>Creator</b> — kreator affiliate dan freelancer: jadwal, antrean, kalender, statistik akun.</li>
          <li><b>Bisnis</b> — UMKM dan brand: workspace per brand, anggota tim, inbox komentar/DM, link pendek, otomasi.</li>
          <li><b>Developer</b> — REST API, API key, webhook, MCP, connect link untuk klien.</li>
        </ul>
        <h2>Sudah ada</h2>
        <p>Login TikTok (Login Kit), posting foto Direct Post/draf, dashboard, jadwal + cron tiap menit, antrean, REST API dasar (destinations, posts, deliveries, insights), OpenAPI di /v1/openapi.json.</p>
        <h2>Belum ada, sedang dibangun</h2>
        <ul>
          <li>Instagram, Threads, Fanspage (Meta) — adapter ada, koneksi akun menyusul.</li>
          <li>Kalender geser, papan ide, pustaka media, link pendek + statistik klik.</li>
          <li>Inbox komentar & DM, otomasi kata kunci, feed Threads.</li>
          <li>Workspace, anggota tim, paket & batas, API key per akun, webhook, MCP server, n8n.</li>
          <li>YouTube, LinkedIn, X, Telegram, Discord, Pinterest.</li>
          <li>API langganan: cek paket, tagihan QRIS, webhook pembayaran.</li>
        </ul>
        <p><a href="/dashboard">Buka dashboard</a> · <a href="/docs/checklist">Checklist fitur</a> · <a href="/docs/api-reference">API reference</a> · <a href="/docs/changelog">Changelog</a></p>`);

      if (path === '/docs' || path.startsWith('/docs/')) return docsPage(path.replace(/^\/docs\/?/, ''));
      if (path === '/docs/changelog') return page('Changelog BeresKonten', `
        <p><a href="/docs">← Dokumentasi</a></p>
        <h2>29 Desember 2026</h2>
        <ul>
          <li>Dashboard pindah ke bereskonten.pages.dev, UI baru sidebar + kartu statistik.</li>
          <li>Tipe akun Creator, Bisnis, Developer bisa diganti di dashboard.</li>
          <li>Dokumentasi, changelog, dan API reference diterbitkan.</li>
          <li>Login TikTok Sandbox + posting foto Direct Post/draf, privasi Hanya saya.</li>
          <li>Izin TikTok ditambah: profil, statistik, video publik.</li>
          <li>Tabel database diperbaiki, antrean dan koneksi dashboard data asli.</li>
          <li>Backend Cloudflare Worker + D1 + cron tiap menit live, REST API dasar.</li>
          <li>Logo dan favicon resmi dipasang.</li>
        </ul>`);
      if (path === '/docs/api-reference') return page('API Reference BeresKonten', `
        <p><a href="/docs">← Dokumentasi</a> · OpenAPI: <a href="/v1/openapi.json">/v1/openapi.json</a></p>
        <h2>Sudah ada</h2>
        <ul>
          <li>GET /health</li><li>GET /v1/openapi.json</li><li>GET /v1/me</li>
          <li>GET|POST /v1/destinations, GET|DELETE /v1/destinations/{id}, POST /v1/destinations/{id}/test</li>
          <li>GET|POST /v1/posts, GET|PATCH|DELETE /v1/posts/{id}</li>
          <li>POST /v1/posts/{id}/schedule, /publish-now, /cancel</li>
          <li>GET /v1/deliveries, POST /v1/deliveries/{id}/retry, /mark-done</li>
          <li>GET /v1/insights/summary</li>
        </ul>
        <h2>Akan dibangun</h2>
        <ul>
          <li>Akun: daftar, putus, kuota terbit, info kreator TikTok, musik TikTok.</li>
          <li>Media: upload, dari URL, chunked, pustaka.</li>
          <li>Komentar & statistik per akun/post, feed Threads.</li>
          <li>Inbox DM, otomasi kata kunci, balasan tersimpan.</li>
          <li>Ide, link pendek + klik, workspace/profile, anggota tim.</li>
          <li>Connect link, headless connect, webhook, API key per akun, rate limit.</li>
          <li>MCP server, node n8n.</li>
          <li>Langganan: cek paket, tagihan QRIS, webhook pembayaran.</li>
        </ul>`);
      if (path === '/docs/checklist') return page('Checklist Fitur BeresKonten', `
        <p><a href="/docs">← Dokumentasi</a> · Dicek satu per satu dari struktur docs.tebar.app, ditulis ulang dengan kata sendiri.</p>
        <h2>Panduan</h2><ul>
          <li>✅ Pengenalan, mulai cepat (dashboard + login TikTok)</li>
          <li>⬜ Paket & batas</li><li>✅ Buat post, antrean</li>
          <li>⬜ Kalender geser, ide, media, link pendek</li>
          <li>⬜ Komentar, feed, inbox DM, otomasi, AI agent</li>
          <li>🟡 Statistik (akun TikTok ada, per post belum)</li>
          <li>🟡 Akun (TikTok ada, Meta menyusul)</li>
          <li>⬜ Workspace, anggota tim, pengaturan</li>
          <li>⬜ Hubungkan AI, contoh prompt, n8n</li>
          <li>⬜ Batasan, kualitas video, keamanan, bantuan</li></ul>
        <h2>Platform</h2><ul>
          <li>✅ TikTok</li><li>⬜ Instagram, Threads, Fanspage (adapter siap)</li>
          <li>🟡 YouTube, LinkedIn, Pinterest (adapter siap, review/akses pemilik)</li>
          <li>🟡 X (OAuth2 PKCE + posting pay-per-use; perlu X_CLIENT_ID dan kredit app pemilik), Telegram (bot sendiri dari BotFather), Discord (OAuth bot; perlu aplikasi/bot pemilik)</li></ul>
        <h2>Developer</h2><ul>
          <li>✅ REST API dasar, OpenAPI, API reference, changelog</li>
          <li>⬜ API key per akun, webhook, rate limit, error docs</li>
          <li>⬜ Profile, connect link, headless connect, MCP, n8n</li></ul>`);

      if (path === '/privacy') return new Response(privacyPage(), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (path === '/terms') return new Response(termsPage(), { headers: { 'content-type': 'text/html; charset=utf-8' } });

      const connectMatch = path.match(/^\/connect\/([A-Za-z0-9]+)(\/start)?$/);
      if (connectMatch && method === 'GET') {
        const token = connectMatch[1];
        if (!connectMatch[2]) {
          const { link, error } = await resolveConnectToken(env, token);
          if (error) return new Response(connectPage({ error }), { status: 410, headers: { 'content-type': 'text/html; charset=utf-8' } });
          if (link.headless) return new Response(null,{ status:302, headers:{
            location:'/connect/'+token+'/start','referrer-policy':'no-referrer','cache-control':'private, no-store',
          } });
          return new Response(connectPage({ link, token }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
        }
        const { link, attempt, error } = await startConnectAttempt(env, token);
        if (error) return new Response(connectPage({ error }), { status: 410, headers: { 'content-type': 'text/html; charset=utf-8' } });
        const headers = new Headers({ location: CONNECT_PLATFORMS[link.platform].start + '?connect_attempt=' + attempt.id });
        headers.append('set-cookie', `bk_connect=${attempt.id}; Path=/; Max-Age=1800; HttpOnly; Secure; SameSite=Lax`);
        return new Response(null, { status: 302, headers });
      }
      if (path === '/connect' || path.startsWith('/connect/')) {
        return new Response(connectPage({ error: 'Tautan sambung tidak valid. Minta tautan baru ke pengelola akunmu.' }), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      if (path === '/auth/tiktok-business/start') {
        const user = await currentUser(env, request).catch(() => null);
        if (!user) return new Response(null, { status: 302, headers: { location: '/login' } });
        const destination = await ownedDestination(env, user.id, url.searchParams.get('destination_id') || '');
        if (!destination || destination.platform !== 'tiktok') return page('Pilih akun TikTok', '<p>Sambungkan TikTok Business dari akun TikTok yang sudah ada di BeresKonten.</p><a class="primary" href="/dashboard/accounts">Kembali ke akun sosial</a>');
        if (!resourceAllowed(user.id,await accessibleWorkspaces(env,user),destination,'accounts:connect')) return fail(403,'forbidden','Hanya pemilik atau admin workspace yang dapat menyambungkan akun.');
        if (!tiktokBusinessConfig(env).configured) return page('TikTok Business belum dikonfigurasi', '<p>Akses Accounts API belum dipasang. Content Posting TikTok tetap dapat dipakai terpisah.</p><a class="primary" href="/dashboard/accounts">Kembali ke akun sosial</a>');
        if (!tokenEncryptionKeyValid(env)) return callbackFailure(503, 'token_storage_unavailable');
        const state = crypto.randomUUID();
        const authUrl = 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({
          client_key: tiktokBusinessConfig(env).appId,
          scope: TIKTOK_BUSINESS_SCOPES,
          response_type: 'code',
          redirect_uri: `${trustedOrigin(request, url)}/auth/tiktok-business/callback`,
          state,
        }).toString();
        const headers = new Headers({ location: authUrl });
        headers.append('set-cookie', oauthStateCookie('bk_ttb_state', state));
        headers.append('set-cookie', oauthStateCookie('bk_ttb_dest', destination.id));
        return new Response(null, { status: 302, headers });
      }
      if (path === '/auth/tiktok-business/callback') {
        const clear = ['bk_ttb_state','bk_ttb_dest'].map((name) => oauthStateCookie(name, '', 0));
        const done = (response) => { for (const cookie of clear) response.headers.append('set-cookie', cookie); return response; };
        if (!oauthStateOk(request, 'bk_ttb_state', url)) return done(callbackFailure(400, callbackStateReason(request, 'bk_ttb_state', url)));
        const user = await currentUser(env, request).catch(() => null);
        if (!user) return done(new Response(null, { status: 302, headers: { location: '/login' } }));
        const code = url.searchParams.get('auth_code') || url.searchParams.get('code');
        if (!code) return done(callbackFailure(400, url.searchParams.get('error') === 'access_denied' ? 'provider_denied' : 'provider_no_code'));
        const destinationId = (request.headers.get('cookie') || '').match(/(?:^|;\s*)bk_ttb_dest=([^;]+)/)?.[1] || '';
        const destination = await ownedDestination(env, user.id, decodeURIComponent(destinationId));
        if (!destination || destination.platform !== 'tiktok') return done(callbackFailure(409, 'sync_incomplete'));
        try {
          if (!resourceAllowed(user.id,await accessibleWorkspaces(env,user),destination,'accounts:connect')) return done(fail(403,'forbidden','Hanya pemilik atau admin workspace yang dapat menyambungkan akun.'));
          const data = await exchangeTikTokBusinessCode(env, code,
            `${trustedOrigin(request, url)}/auth/tiktok-business/callback`);
          if (!resourceAllowed(user.id,await accessibleWorkspaces(env,user),destination,'accounts:connect'))
            return done(fail(403,'forbidden','Izin workspace sudah berubah.'));
          await saveTikTokBusinessConnection(env, destination, data);
          return done(new Response(null, { status: 302, headers: { location: '/dashboard/accounts?ok=TikTok+Business+tersambung' } }));
        } catch (err) {
          if (err.code==='tenant_conflict') return done(fail(409,err.code,err.message));
          await recordError(env, { message: 'Callback TikTok Business gagal', code: err.code || 'tiktok_business_failed',
            route: '/auth/tiktok-business/callback', method: 'GET', status: err.status || 502 }).catch(() => {});
          return done(callbackFailure(err.status || 502,
            String(err.code || '').startsWith('token_encryption_key_') ? 'token_storage_unavailable' : 'connection_save_failed'));
        }
      }

      if (path === '/auth/shopee-seller/start') {
        if (method!=='GET') return fail(405,'method_not_allowed','Gunakan GET.');
        const user = await currentUser(env, request).catch(() => null);
        if (!user) return new Response(null, { status: 302, headers: { location: '/login' } });
        if (!shopeeSellerConfig(env).configured) return page('Shopee Seller belum dikonfigurasi', '<p>Partner App Shopee belum dipasang. Isi Partner ID dan Partner Key di Worker setelah app disetujui.</p><a class="primary" href="/dashboard/accounts">Kembali ke akun sosial</a>');
        if (!tokenEncryptionKeyValid(env)) return callbackFailure(503, 'token_storage_unavailable');
        const spaces=await accessibleWorkspaces(env,user);
        const requested=url.searchParams.get('workspace_id') || 'main';
        const workspace=spaces.find(w=>requested==='main'?w.is_default && w.role==='owner':w.id===requested);
        if (!workspace || !canWorkspaceRole(workspace.role,'accounts:connect'))
          return fail(403,'forbidden','Hanya pemilik atau admin workspace yang dapat menyambungkan toko.');
        const state=await beginSellerState(env.DB,user.id,workspace.id);
        const redirect=new URL('/auth/shopee-seller/callback',trustedOrigin(request,url));
        redirect.searchParams.set('state',state);
        const headers = new Headers({ location: await shopeeAuthUrl(env,redirect.href),'referrer-policy':'no-referrer' });
        headers.append('set-cookie', oauthStateCookie('bk_shopee_state', state));
        return new Response(null, { status: 302, headers });
      }
      if (path === '/auth/shopee-seller/callback') {
        const clear = ['bk_shopee_state','bk_shopee_ws'].map((name) => oauthStateCookie(name, '', 0));
        const done = (response) => { for (const cookie of clear) response.headers.append('set-cookie', cookie); return response; };
        const user = await currentUser(env, request).catch(() => null);
        if (!user) return done(new Response(null, { status: 302, headers: { location: '/login' } }));
        const workspaceId=await consumeSellerState(env.DB,request,user.id).catch(()=>null);
        if (!workspaceId) return done(callbackFailure(400,'state_mismatch'));
        const code=url.searchParams.get('code'), shopId=url.searchParams.get('shop_id');
        if (!code || url.searchParams.getAll('code').length!==1 || url.searchParams.getAll('shop_id').length!==1 ||
            !/^[1-9][0-9]*$/.test(shopId || '') || !Number.isSafeInteger(Number(shopId)))
          return done(callbackFailure(400,'provider_no_code'));
        const spaces=await accessibleWorkspaces(env,user);
        if (!canWorkspaceRole(spaces.find(w=>w.id===workspaceId)?.role,'accounts:connect'))
          return done(fail(403,'forbidden','Akses workspace tidak tersedia.'));
        try {
          const data = await exchangeShopeeSellerCode(env, code, shopId);
          if (!resourceAllowed(user.id,await accessibleWorkspaces(env,user),{workspace_id:workspaceId},'accounts:connect'))
            return done(fail(403,'forbidden','Izin workspace sudah berubah.'));
          const saved = await saveShopeeSellerShop(env, { user_id: user.id, workspace_id: workspaceId }, shopId, data);
          const row = await getShopeeSellerShop(env, user.id, saved.id, spaces);
          if (row) await callShopeeSeller(env, row, 'shop/info', {}).catch(() => null);
          return done(new Response(null, { status: 302, headers: { location: '/dashboard/shopee-seller?' + new URLSearchParams({ shop:saved.id, ...(workspaceId ? { workspace_id:workspaceId } : {}) }) } }));
        } catch (err) {
          if (err.code==='tenant_conflict') return done(fail(409,err.code,err.message));
          await recordError(env, { message: 'Callback Shopee Seller gagal', code: err.code || 'shopee_seller_failed',
            route: '/auth/shopee-seller/callback', method: 'GET', status: err.status || 502 }).catch(() => {});
          return done(callbackFailure(err.status || 502,
            String(err.code || '').startsWith('token_encryption_key_') ? 'token_storage_unavailable' : 'connection_save_failed'));
        }
      }
      if (path === '/auth/tiktok/start') {
        if (!(env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY)) return page('TikTok belum siap', '<p>Koneksi TikTok belum tersedia. Coba lagi nanti atau pilih akun lain di dasbor.</p>');
        const connectState = await connectAttemptState(env, request, url, 'tiktok');
        if (connectState === 'invalid') return connectInvalidPage();
        if (!connectState && !(await currentUser(env, request).catch(() => null))) {
          return new Response(null, { status: 302, headers: { location: '/login' } });
        }
        if (!tokenEncryptionKeyValid(env)) return callbackFailure(503, 'token_storage_unavailable');
        const state = connectState || crypto.randomUUID();
        const authUrl = 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({
          client_key: (env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY),
          scope: 'user.info.basic,user.info.profile,user.info.stats,video.list,video.publish,video.upload',
          response_type: 'code',
          redirect_uri: `${trustedOrigin(request, url)}/auth/tiktok/callback`,
          state,
        }).toString();
        return new Response(null, { status: 302, headers: { location: authUrl, 'set-cookie': oauthStateCookie('bk_tt_state', state) } });
      }
      if (path === '/auth/tiktok/callback') {
        const connectCtx = await connectContext(env, request, url, 'tiktok');
        if (connectCtx?.invalid) return connectInvalidPage();
        if (!oauthStateOk(request, 'bk_tt_state', url)) {
          const denied = page('TikTok belum tersambung', '<p>Sesi penyambungan tidak cocok atau kedaluwarsa. Coba lagi dari dashboard.</p>');
          return new Response(denied.body, { status: 400, headers: denied.headers });
        }
        const loginUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
        if (!connectCtx && !loginUser) {
          return new Response(null, { status: 302, headers: { location: '/login', 'set-cookie': oauthStateCookie('bk_tt_state', '', 0) } });
        }
        const code = url.searchParams.get('code');
        if (!code) {
          await failConnectAttempt(env, connectCtx);
          const providerError = url.searchParams.get('error');
          return callbackFailure(400, providerError === 'access_denied'
            ? 'provider_denied' : providerError ? 'provider_error' : 'provider_no_code');
        }
        if (!(env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY) || !(env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET)) return page('TikTok belum siap', '<p>Koneksi TikTok belum tersedia. Coba lagi nanti atau pilih akun lain di dasbor.</p>');
        let tokenRes;
        try {
          tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', { redirect:'error',
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_key: (env.TIKTOK_SANDBOX_CLIENT_KEY || env.TIKTOK_CLIENT_KEY),
              client_secret: (env.TIKTOK_SANDBOX_CLIENT_SECRET || env.TIKTOK_CLIENT_SECRET),
              code,
              grant_type: 'authorization_code',
              redirect_uri: `${trustedOrigin(request, url)}/auth/tiktok/callback`,
            }).toString(),
          });
        } catch {
          await recordError(env, { message: 'TikTok tidak bisa dihubungi saat penukaran otorisasi',
            code: 'provider_unreachable', route: '/auth/tiktok/callback', method: 'GET', status: 502 }).catch(() => {});
          await failConnectAttempt(env, connectCtx);
          return callbackFailure(502, 'provider_unreachable');
        }
        const tokenBody = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || typeof tokenBody.access_token !== 'string' || !tokenBody.access_token) {
          await failConnectAttempt(env, connectCtx);
          return page('TikTok gagal tersambung', '<p role="alert">TikTok menolak penukaran otorisasi. Selama aplikasi masih sandbox, hanya akun target yang terdaftar di sandbox yang bisa tersambung; periksa akun TikTok yang dipilih. Kode otorisasi juga hanya berlaku sekali dan sebentar, jadi mulai proses baru dari dasbor.</p><a class="primary" href="/dashboard/accounts">Periksa akun sosial</a>');
        }
        let connId = crypto.randomUUID();
        let reusedConnection = false;
        const ownerUserId = connectCtx?.ownerUserId || loginUser?.id;
        try {
          await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT NOT NULL, external_id TEXT, access_token TEXT NOT NULL, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
          const saved = await saveCallbackConnection(env, connectCtx, loginUser, connId, 'tiktok',
            tokenBody.access_token, tokenBody.refresh_token,
            typeof tokenBody.open_id === 'string' ? tokenBody.open_id : null, tokenBody.scope || null,
            Number.isFinite(Number(tokenBody.expires_in)) && Number(tokenBody.expires_in) > 0
              ? new Date(Date.now() + Math.min(Number(tokenBody.expires_in), 31536000) * 1000).toISOString() : null,
            { reuseExternal: true });
          connId = saved.id;
          reusedConnection = saved.reused;
        } catch (err) {
          // Baris baru yang mungkin sempat tertulis dibersihkan; koneksi
          // lama hasil reuse tidak pernah dihapus oleh kegagalan ini.
          if (!reusedConnection) await rollbackCallbackConnection(env, connId).catch(() => {});
          return callbackSaveFailure(env, connectCtx, 'tiktok', err);
        }
        let synced = [];
        try {
          await env.DB.prepare('CREATE TABLE IF NOT EXISTS destinations (id TEXT PRIMARY KEY, platform TEXT, name TEXT, chat_id TEXT, username TEXT, created_at TEXT, updated_at TEXT)').run();
          let profile = {};
          try {
            const pr = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,avatar_url,display_name,username,follower_count,video_count', { headers: { authorization: `Bearer ${tokenBody.access_token}` } });
            profile = (await pr.json().catch(() => ({})))?.data?.user || {};
          } catch (e) {}
          const openId = (typeof tokenBody.open_id === 'string' && tokenBody.open_id)
            || (typeof profile.open_id === 'string' && profile.open_id) || null;
          if (!openId) throw Object.assign(new Error('TikTok profile identity missing'), { code: 'sync_incomplete' });
          synced = [await upsertDestination(env, {
            platform: 'tiktok', name: profile.username ? '@' + profile.username : (profile.display_name || 'TikTok'),
            chat_id: openId, username: profile.username || null,
            metadata: { display_name: profile.display_name || null, avatar_url: profile.avatar_url || null, follower_count: profile.follower_count ?? null, video_count: profile.video_count ?? null },
          }, { ownerUserId, workspaceId: connectCtx?.workspaceId || null, connectionId: connId })];
        } catch (e) {}
        if (!synced?.length) {
          if (!reusedConnection) return incompleteSync(env, connectCtx, connId);
          await failConnectAttempt(env, connectCtx);
          return callbackFailure(409, 'sync_incomplete');
        }
        if (connectCtx) {
          if (!(await completeConnectAttempt(env, connectCtx))) {
            if (!reusedConnection) return incompleteSync(env, connectCtx, connId);
            await failConnectAttempt(env, connectCtx);
            return callbackFailure(409, 'sync_incomplete');
          }
          return connectDoneResponse(env, connectCtx, 'tiktok', synced);
        }
        const connCookie = `bk_tiktok_conn=${connId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`;
        if (loginUser) return new Response(null, { status: 302, headers: { location: '/dashboard?ok=TikTok+tersambung', 'set-cookie': connCookie } });
        const res = page('TikTok tersambung', '<p>Akun TikTok berhasil disambungkan ke BeresKonten.</p><p><a class="primary" href="/dashboard">Ke dasbor</a> · <a href="/demo">Lanjut buat konten demo</a></p>');
        res.headers.set('set-cookie', connCookie);
        return res;
      }

      if (path === '/dashboard/type') { const t = ['creator','bisnis','developer'].includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'creator'; return new Response(null, { status: 302, headers: { location: '/dashboard', 'set-cookie': `bk_type=${t}; Path=/; Max-Age=31536000; SameSite=Lax; Secure` } }); }
      if (dashboardPages.has(path) && path !== '/dashboard') {
        const user = request.__bkUser;
        if (user && !user.onboarded_at) return new Response(null, { status: 302, headers: { location: '/welcome' } });
        await ensureIsolation(env).catch(() => {});
        const wsIds = await accessibleWsIds(env, user?.id);
        const ph = wsIds.map(() => '?').join(',') || "''";
        const scope = [user?.id || '', ...wsIds];
        const { results: destinations } = await env.DB.prepare(`SELECT id, platform, name, username FROM destinations WHERE user_id = ? OR workspace_id IN (${ph}) ORDER BY platform, created_at`).bind(...scope).all().catch(() => ({ results: [] }));
        const counts = { scheduled: 0, published: 0, draft: 0, failed: 0, total: 0, apiKeys: 0 };
        const { results: statusRows } = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM posts WHERE user_id = ? OR workspace_id IN (${ph}) GROUP BY status`).bind(...scope).all().catch(() => ({ results: [] }));
        for (const r of statusRows) { counts.total += r.n; if (counts[r.status] !== undefined) counts[r.status] = r.n; }
        const perPage = 20;
        const queueView = url.searchParams.get('view') === 'history' ? 'history' : 'scheduled';
        const queueStatuses = queueView === 'history' ? ['published','partially_published','failed','cancelled'] : ['scheduled','publishing','draft','action_required','retry_wait','pending'];
        const queueCounts = { scheduled: 0, history: 0 };
        for (const r of statusRows) queueCounts[['published','partially_published','failed','cancelled'].includes(r.status) ? 'history' : 'scheduled'] += r.n;
        const number = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
        const pagesCount = Math.max(1, Math.ceil(queueCounts[queueView] / perPage));
        const { results: posts } = await env.DB.prepare(`SELECT * FROM posts WHERE (user_id = ? OR workspace_id IN (${ph})) AND status IN (${queueStatuses.map(() => '?').join(',')}) ORDER BY COALESCE(scheduled_at, created_at) ${queueView === 'history' ? 'DESC' : 'ASC'} LIMIT ? OFFSET ?`).bind(...scope, ...queueStatuses, perPage, (number - 1) * perPage).all().catch(() => ({ results: [] }));
        const destById = new Map(destinations.map(d => [d.id, d]));
        const postIds = posts.map(p => p.id);
        const deliveries = postIds.length ? (await env.DB.prepare(`SELECT d.post_id, d.destination_id, d.status FROM deliveries d WHERE d.post_id IN (${postIds.map(() => '?').join(',')})`).bind(...postIds).all().catch(() => ({ results: [] }))).results : [];
        for (const p of posts) {
          const rows = deliveries.filter(d => d.post_id === p.id);
          let ids = [];
          try { ids = JSON.parse(p.destination_ids || '[]'); } catch {}
          p.targets = rows.length ? rows.map(d => {
            const visible=destById.get(d.destination_id);
            return {name:visible?.name || visible?.username || 'Akun tidak tersedia',
              username:visible?.username,platform:visible?.platform || '—',status:d.status};
          })
            : ids.map(id => destById.get(id)).filter(Boolean).map(d => ({ name: d.name || d.username || d.id, username: d.username, platform: d.platform, status: p.status }));
        }
        const { results: actRows } = await env.DB.prepare(`SELECT substr(created_at,1,10) AS day, COUNT(*) AS n FROM posts WHERE created_at >= date('now','-29 days') AND (user_id = ? OR workspace_id IN (${ph})) GROUP BY day`).bind(...scope).all().catch(() => ({ results: [] }));
        const actMap = Object.fromEntries(actRows.map((r) => [r.day, r.n]));
        const activity = [];
        for (let i = 29; i >= 0; i--) { const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); activity.push({ day, count: actMap[day] || 0 }); }
        const dashUrl = new URL(trustedOrigin(request, url) + url.pathname + url.search);
        return dashboardPage(env, request, dashUrl, { user, destinations, counts, posts, number, pages: pagesCount, activity, queueView, queueCounts }, csrfGuard);
      }
      if (path === '/demo' || path === '/demo/publish' || path === '/demo/status' || path === '/dashboard' || path === '/dashboard/schedule' || path === '/dashboard/tiktok/creator-info') {
        const cookie = request.headers.get('cookie') || '';
        const sess = (cookie.match(/bk_tiktok_conn=([0-9a-f-]{36})/) || cookie.match(/bk_session=([0-9a-f-]{36})/) || [])[1];
        const conn = sess ? await env.DB.prepare("SELECT id, user_id, scope, expires_at FROM connections WHERE id = ? AND platform = 'tiktok'").bind(sess).first().catch(() => null) : null;
        const googleUser = request.__bkUser || await currentUser(env, request);
        // /dashboard* sudah lolos gerbang sesi utama di atas. Koneksi TikTok
        // hanya syarat untuk /demo, bukan pengganti login dashboard.
        if (path.startsWith('/demo') && (!googleUser || !conn || conn.user_id !== googleUser.id)) {
          return page('Sambungkan TikTok dulu', '<p>Masuk ke BeresKonten lalu <a href="/auth/tiktok/start">hubungkan akun TikTok milikmu</a> untuk membuat konten demo.</p>');
        }

        if (path.startsWith('/demo') && (expiryMs(conn.expires_at)??Infinity)<=Date.now())
          return page('Akses TikTok kedaluwarsa','<p role="alert">Hubungkan ulang akun untuk melanjutkan.</p><a href="/auth/tiktok/start">Hubungkan ulang TikTok</a>');

        if (path === '/dashboard/tiktok/creator-info' && method === 'GET') {
          if (!googleUser) return fail(401, 'unauthorized', 'Masuk dulu untuk membaca creator-info TikTok');
          const dest = await ownedDestination(env, googleUser.id, url.searchParams.get('destination_id') || '');
          if (!dest || dest.platform !== 'tiktok') return fail(404, 'not_found', 'Akun TikTok tidak ditemukan');
          if (await isAccountPlanSuspended(env, dest).catch(() => false)) return fail(422, 'account_plan_inactive', 'Akun TikTok nonaktif karena batas paket; aktifkan akun ini dulu');
          try {
            const token = await connectionToken(env, 'tiktok', { connectionId: dest.connection_id, ownerUserId: googleUser.id, destination: dest });
            if (!token) return fail(401, 'needs_reauth', 'TikTok belum terhubung atau token kedaluwarsa');
            return json({ data: await tiktokCreatorInfo(token) });
          } catch (err) { return fail(err.status || 502, err.code || 'tiktok_failed', err.message); }
        }
        if (path === '/dashboard/schedule' && method === 'POST') {
          const form = await request.formData();
          const caption = String(form.get('caption') || '');
          if (caption.length > 4096) return page('Caption terlalu panjang', '<p role="alert">Caption maksimal 4096 karakter.</p><a href="/dashboard/compose">Kembali</a>');
          let mediaUrls = [];
          try {
            const parsed = JSON.parse(String(form.get('media_urls') || '[]'));
            if (Array.isArray(parsed)) mediaUrls = parsed.map(String).filter(Boolean).slice(0, 35);
          } catch {}
          const mediaUrl = mediaUrls[0] || String(form.get('media_url') || form.get('photo') || '');
          if (!mediaUrls.length && mediaUrl) mediaUrls = [mediaUrl];
          for (const value of mediaUrls) {
            try { validatePublicHttpsUrl(value, 'media_urls'); }
            catch (e) { return page('Media tidak valid', `<p role="alert">${escapeDemoText(e.message)}</p><a href="/dashboard/compose">Kembali</a>`); }
          }
          const whenRaw = String(form.get('scheduled_at') || form.get('at') || '');
          const when = whenRaw ? new Date(whenRaw + ':00+07:00') : new Date();
          const wantedDest = String(form.get('destination_id') || '');
          await ensureIsolation(env).catch(() => {});
          let dest = wantedDest
            ? await ownedDestination(env, googleUser?.id, wantedDest)
            : await env.DB.prepare("SELECT * FROM destinations WHERE platform = 'tiktok' AND user_id = ? ORDER BY created_at DESC").bind(googleUser?.id || '').first().catch(() => null);
          let targetOptions = {};
          try { targetOptions = normalizeTargetOptions(JSON.parse(String(form.get('target_options') || '{}'))); }
          catch (e) { return page('Opsi TikTok tidak valid', `<p role="alert">${escapeDemoText(e.message)}</p><a href="/dashboard/compose">Kembali</a>`); }
          if (dest?.platform === 'tiktok') {
            const opt = targetOptions[dest.id] || {};
            const isVideo = opt.media_type === 'video' || /\.(mp4|mov|webm)(?:\?|$)/i.test(mediaUrl);
            if (opt.music_usage_confirmed !== true || (!opt.privacy_level && (opt.post_mode !== 'MEDIA_UPLOAD' || !isVideo))) {
              return page('Pilihan TikTok belum lengkap', '<p role="alert">Pilih privasi dari creator-info dan setujui Music Usage Confirmation sebelum menjadwalkan.</p><a href="/dashboard/compose">Kembali</a>');
            }
            if ((opt.brand_content_toggle || opt.brand_organic_toggle) && opt.privacy_level === 'SELF_ONLY') {
              return page('Disclosure TikTok tidak valid', '<p role="alert">Konten komersial tidak boleh SELF_ONLY.</p><a href="/dashboard/compose">Kembali</a>');
            }
            if (await isAccountPlanSuspended(env, dest).catch(() => false)) {
              return page('Akun nonaktif', '<p role="alert">Akun TikTok nonaktif karena batas paket; aktifkan akun ini dulu.</p><a href="/dashboard/accounts">Periksa akun</a>');
            }
          }
          if (dest) {
            try {
              validatePostContentForDestinations(
                { mediaItems: mediaUrls.map((value) => ({ url: value })), targetOptions }, [dest]);
              const textLimit = { x: 280, discord: 2000, telegram: mediaUrls.length ? 1024 : 4096 }[dest.platform];
              if (textLimit && caption.length > textLimit) {
                throw Object.assign(new Error('Caption ' + dest.platform + ' maksimal ' + textLimit + ' karakter.'), { status: 422 });
              }
            } catch (e) { return page('Konten tidak valid untuk tujuan', `<p role="alert">${escapeDemoText(e.message)}</p><a href="/dashboard/compose">Kembali</a>`); }
          }
          if (!dest) {
            dest = await withAccountQuotaLock(env, googleUser?.id || null, async () => {
              await assertAccountLimit(env, googleUser?.id);
              const id = crypto.randomUUID();
              await env.DB.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
                .bind(id, 'tiktok', 'TikTok', null, null, googleUser?.id || null, now(), now()).run();
              return { id };
            }).catch((e) => { throw e; });
          }
          try { await reservePostQuota(env, googleUser?.id, 1); }
          catch (e) { return page('Kuota tercapai', `<p role="alert">${escapeDemoText(e.message)}</p><a href="/demo">Kembali ke demo</a>`); }
          const postId = crypto.randomUUID();
          try {
            await ensurePostSchema(env);
            await env.DB.prepare('INSERT INTO posts (id, text, media_url, media_items, destination_ids, caption_variants, target_options, status, user_id, workspace_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
              .bind(postId, caption, mediaUrl, JSON.stringify(mediaUrls.map((value) => ({ url: value }))), JSON.stringify([dest.id]), '{}', JSON.stringify(targetOptions), 'draft', googleUser?.id || null, dest.workspace_id || null, now(), now()).run();
          } catch (e) { await releasePostQuota(env, googleUser?.id, 1); throw e; }
          const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(postId).first();
          await schedulePost(env, post, when.toISOString());
          return new Response(null, { status: 302, headers: { location: '/dashboard?ok=1' } });
        }
        if (path === '/dashboard' && method === 'GET') {
          if (googleUser && !googleUser.onboarded_at) return new Response(null, { status: 302, headers: { location: '/welcome' } });
          await ensureIsolation(env).catch(() => {});
          const homeWs = await accessibleWsIds(env, googleUser?.id);
          const homeWsPh = homeWs.map(() => '?').join(',') || "''";
          const { results: destinations } = await env.DB.prepare(`SELECT id, platform, name, username FROM destinations WHERE user_id = ? OR workspace_id IN (${homeWsPh}) ORDER BY platform, created_at`).bind(googleUser?.id || '', ...homeWs).all().catch(() => ({ results: [] }));
          const { results: posts } = await env.DB.prepare(`SELECT * FROM posts WHERE user_id = ? OR workspace_id IN (${homeWsPh}) ORDER BY created_at DESC LIMIT 20`).bind(googleUser?.id || '', ...homeWs).all().catch(() => ({ results: [] }));
          const counts = { scheduled: 0, published: 0, draft: 0, failed: 0, total: 0, apiKeys: 0 };
          const { results: statusRows } = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM posts WHERE user_id = ? OR workspace_id IN (${homeWsPh}) GROUP BY status`).bind(googleUser?.id || '', ...homeWs).all().catch(() => ({ results: [] }));
          for (const r of statusRows) { counts.total += r.n; if (counts[r.status] !== undefined) counts[r.status] = r.n; }
          const keyRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ?').bind(googleUser?.id || '').first().catch(() => null);
          counts.apiKeys = keyRow?.n || 0;
          const { results: actRows } = await env.DB.prepare(`SELECT substr(created_at,1,10) AS day, COUNT(*) AS n FROM posts WHERE created_at >= date('now','-29 days') AND (user_id = ? OR workspace_id IN (${homeWsPh})) GROUP BY day`).bind(googleUser?.id || '', ...homeWs).all().catch(() => ({ results: [] }));
          const actMap = Object.fromEntries(actRows.map((r) => [r.day, r.n]));
          const activity = [];
          for (let i = 29; i >= 0; i--) {
            const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
            activity.push({ day, count: actMap[day] || 0 });
          }
          return new Response(dashboardHomeHtml({ user: googleUser, destinations, counts, posts, activity, ok: url.searchParams.get('ok') ? 'Konten terjadwal.' : '' }),
            { headers: { 'content-type': 'text/html; charset=utf-8' } });
        }
        if (path === '/demo' && method === 'GET') {
          let row = await env.DB.prepare("SELECT access_token FROM connections WHERE id = ?").bind(sess).first().catch(() => null); if (row?.access_token) row = { access_token: await decryptToken(env, row.access_token) };
          let profileHtml = '';
          try {
            const fields = 'open_id,union_id,avatar_url,display_name,bio_description,profile_deep_link,is_verified,username,follower_count,following_count,likes_count,video_count';
            const pr = await fetch(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, { headers: { authorization: `Bearer ${row?.access_token || ''}` } });
            const pj = await pr.json().catch(() => ({}));
            const u = pj.data?.user;
            if (u) profileHtml = demoProfile(u);
            const vr = await fetch('https://open.tiktokapis.com/v2/video/list/?fields=id,title,create_time,share_url', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${row?.access_token || ''}` }, body: JSON.stringify({ max_count: 5 }) });
            const vj = await vr.json().catch(() => ({}));
            const vids = vj.data?.videos || [];
            if (vids.length) profileHtml += demoVideos(vids);
          } catch {}
          return page('Buat konten TikTok', profileHtml + demoForm(url.origin));
        }
        if (path === '/demo/status' && method === 'GET') {
          const publishId = url.searchParams.get('publish_id') || '';
          let row = await env.DB.prepare("SELECT access_token FROM connections WHERE id = ?").bind(sess).first().catch(() => null); if (row?.access_token) row = { access_token: await decryptToken(env, row.access_token) };
          const res = await fetch('https://open.tiktokapis.com/v2/post/publish/status/fetch/', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${row?.access_token || ''}` }, body: JSON.stringify({ publish_id: publishId }) });
          const body = await res.json().catch(() => ({}));
          return page('Status kiriman TikTok', demoStatus(body, publishId));
        }
        if (path === '/demo/publish' && method === 'POST') {
          const form = await request.formData();
          const caption = String(form.get('caption') || '');
          if (caption.length > 4096) return page('Caption terlalu panjang', '<p role="alert">Caption maksimal 4096 karakter.</p><a href="/dashboard/compose">Kembali</a>');
          const mediaUrl = String(form.get('media_url') || ''); const mode = form.get('mode') === 'MEDIA_UPLOAD' ? 'MEDIA_UPLOAD' : 'DIRECT_POST';
          try {
            const granted=grantList(conn.scope);
            if (granted.length && !granted.includes(mode==='MEDIA_UPLOAD'?'video.upload':'video.publish'))
              throw needsReauth(reconnectMessage);
            // Demo terikat koneksi cookie demo ini saja, bukan fallback global.
            const result = await sendToPlatform(env, { platform: 'tiktok', chat_id: null, connection_id: conn.id, user_id: conn.user_id || null }, { media_url: mediaUrl, caption_variants: '{}', post_mode: mode, options: { post_mode: mode, privacy_level: String(form.get('privacy_level') || ''), music_usage_confirmed: form.get('music_usage_confirmed') === '1' } }, caption);
            return page('Hasil terbit', '<p>Terkirim ke TikTok. Periksa pemrosesan sebelum mengirim ulang.</p>' + demoStatus(null, result.provider_message_id));
          } catch (err) {
            if (err.code==='needs_reauth') return page('Periksa izin TikTok','<p role="alert">Periksa izin draf atau publikasi untuk akun ini.</p><a href="/auth/tiktok/start">Hubungkan ulang TikTok</a>');
            return page('Hasil terbit', '<p role="alert">Pengiriman belum dapat dikonfirmasi. Periksa TikTok sebelum mencoba lagi.</p><a href="/demo">Kembali ke demo</a>');
          }
        }
      }
      if (path === '/tiktok-developers-site-verification.txt') return new Response('tiktok-developers-site-verification=7h4O3Qw3I6T7rFyq4jWQ2r0C1zYg6FqM', { headers: { 'content-type': 'text/plain' } });
      if (path === '/media/gamis-lemari-muslim.jpg') {
        const bytes = Uint8Array.from(atob(GAMIS_JPG_BASE64), (c) => c.charCodeAt(0));
        return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' } });
      }
      if (path === '/logo.jpg') {
        const bytes = Uint8Array.from(atob(LOGO_JPG_BASE64), (c) => c.charCodeAt(0));
        return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' } });
      }
      const brandAlias = { '/favicon.png': '/bereskonten-app.png', '/apple-touch-icon.png': '/bereskonten-app.png', '/logo.png': '/bereskonten-logo.png', '/og-image.png': '/bereskonten-og.png', '/icon-192.png': '/bereskonten-app.png', '/icon-512.png': '/bereskonten-app.png' }[path] || path;
      const brandEarly = brandAssetResponse(brandAlias); if (brandEarly) return brandEarly;
      if (path === '/manifest.webmanifest') return json({ name: 'BeresKonten', short_name: 'BeresKonten', start_url: '/', display: 'standalone', background_color: '#1c2c50', theme_color: '#1c2c50', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] });
      const sig = path.match(/^\/tiktok([A-Za-z0-9]+)\.txt$/); if (sig) return new Response(`tiktok-developers-site-verification=${sig[1]}`, { headers: { 'content-type': 'text/plain' } });

      if (path === '/mcp' && method === 'POST') {
        const rpc = await request.json().catch(() => ({}));
        const tools = [
          { name: 'me', description: 'Info akun BeresKonten', inputSchema: { type: 'object', properties: {} } },
          { name: 'list_accounts', description: 'Daftar akun sosial terhubung dengan pagination dan filter platform, pencarian nama/username, dan status (active/needs_reauth)', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, page: { type: 'number' }, limit: { type: 'number' }, search: { type: 'string' }, status: { type: 'string', enum: ['active', 'needs_reauth'] } } } },
          { name: 'sync_meta_accounts', description: 'Sinkronkan Fanspage dan Instagram dari koneksi Meta jadi tujuan posting', inputSchema: { type: 'object', properties: {} } },
          { name: 'list_destinations', description: 'Daftar tujuan posting, saring dengan platform (threads/instagram/facebook/tiktok)', inputSchema: { type: 'object', properties: { platform: { type: 'string' } } } },
          { name: 'list_posts', description: 'Daftar post dengan filter status, exclude_status, account_id, sort, from/to, limit, cursor', inputSchema: { type: 'object', properties: { status: { type: 'string' }, exclude_status: { type: 'string' }, account_id: { type: 'string' }, sort: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, limit: { type: 'number' }, cursor: { type: 'string' } } } },
          { name: 'create_post', description: 'Buat post ke tujuan terpilih (Threads teks/gambar, Instagram wajib media_url). scheduled_at ISO benar-benar menjadwalkan, publish_now terbit sekarang', inputSchema: { type: 'object', properties: { text: { type: 'string' }, title: { type: 'string' }, media_url: { type: 'string' }, link_url: { type: 'string' }, alt_text: { type: 'string' }, scheduled_at: { type: 'string' }, publish_now: { type: 'boolean' }, destination_ids: { type: 'array', items: { type: 'string' } }, content: { type: 'string' }, targets: { type: 'array', items: { type: 'object' } }, media_ids: { type: 'array', items: { type: 'string' } }, media_urls: { type: 'array', items: { type: 'string' } } } } },
          { name: 'publish_post', description: 'Terbitkan post sekarang', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'list_comments', description: 'Daftar komentar; platform facebook/instagram/threads (Threads butuh post_id)', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, post_id: { type: 'string' }, media_id: { type: 'string' }, destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'list_ideas', description: 'Papan ide per workspace: kolom Ideas/In progress/Ready + kolom sendiri beserta idenya', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'create_idea', description: 'Buat ide konten di kolom papan ide', inputSchema: { type: 'object', properties: { text: { type: 'string' }, workspace_id: { type: 'string' }, column_id: { type: 'string' }, position: { type: 'number' } }, required: ['text'] } },
          { name: 'update_idea', description: 'Edit teks/urutan ide', inputSchema: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' }, position: { type: 'number' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'move_idea', description: 'Pindah ide ke kolom lain, position = indeks tujuan (0 paling atas)', inputSchema: { type: 'object', properties: { id: { type: 'string' }, column_id: { type: 'string' }, position: { type: 'number' }, workspace_id: { type: 'string' } }, required: ['id','column_id'] } },
          { name: 'create_idea_column', description: 'Tambah kolom papan ide sendiri', inputSchema: { type: 'object', properties: { name: { type: 'string' }, workspace_id: { type: 'string' }, position: { type: 'number' } }, required: ['name'] } },
          { name: 'idea_to_post', description: 'Ubah ide jadi postingan draf', inputSchema: { type: 'object', properties: { id: { type: 'string' }, workspace_id: { type: 'string' }, destination_ids: { type: 'array', items: { type: 'string' } }, media_url: { type: 'string' }, text: { type: 'string' } }, required: ['id'] } },
          { name: 'list_links', description: 'Daftar link pendek workspace', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'create_link', description: 'Buat link pendek, slug pilihan opsional', inputSchema: { type: 'object', properties: { url: { type: 'string' }, slug: { type: 'string' }, title: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['url'] } },
          { name: 'update_link', description: 'Edit link pendek (url/slug/judul)', inputSchema: { type: 'object', properties: { id: { type: 'string' }, url: { type: 'string' }, slug: { type: 'string' }, title: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'link_stats', description: 'Statistik klik link pendek per hari', inputSchema: { type: 'object', properties: { id: { type: 'string' }, days: { type: 'number' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'calendar_posts', description: 'Postingan rentang kalender bulan/minggu', inputSchema: { type: 'object', properties: { view: { type: 'string' }, date: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, timezone: { type: 'string' } } } },
          { name: 'import_posts_csv', description: 'Impor postingan terjadwal dari CSV (header text,scheduled_at,destination_ids,media_url opsional; destination_ids dipisah titik koma)', inputSchema: { type: 'object', properties: { csv: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['csv'] } },
          { name: 'list_media', description: 'Daftar media pustaka milik user/workspace', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' }, limit: { type: 'number' }, offset: { type: 'number' } } } },
          { name: 'media_usage', description: 'Pemakaian dan kuota media pemilik API key (aset external tidak memakan kuota R2)', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'update_media', description: 'Ubah metadata media: alt_text, filename, width, height', inputSchema: { type: 'object', properties: { id: { type: 'string' }, alt_text: { type: 'string' }, filename: { type: 'string' }, width: { type: 'number' }, height: { type: 'number' } }, required: ['id'] } },
          { name: 'bulk_delete_media', description: 'Hapus banyak media sekaligus; yang masih dipakai post aktif dilewati dan dilaporkan per id', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] } },
          { name: 'list_inbox', description: 'Daftar percakapan inbox DM Facebook/Instagram', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'comment_counts', description: 'Hitung komentar belum dibalas dari state lokal sinkronisasi terakhir', inputSchema: { type: 'object', properties: {} } },
          { name: 'sync_comments', description: 'Sinkronkan komentar terbaru dari platform terhubung ke state lokal', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, account_ids: { type: 'array', items: { type: 'string' } } } } },
          { name: 'update_comment_status', description: 'Ubah status komentar terpadu: unreplied, replied, ignored', inputSchema: { type: 'object', properties: { id: { type: 'string' }, reply_status: { type: 'string' } }, required: ['id','reply_status'] } },
          { name: 'resolve_comments', description: 'Tandai komentar terpilih selesai tanpa membalas', inputSchema: { type: 'object', properties: { comment_ids: { type: 'array', items: { type: 'string' } } }, required: ['comment_ids'] } },
          { name: 'list_conversations', description: 'Daftar percakapan DM terpadu dengan status open/done dan belum dibaca', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, status: { type: 'string' }, q: { type: 'string' }, limit: { type: 'number' }, cursor: { type: 'string' } } } },
          { name: 'list_dm_messages', description: 'Daftar pesan satu percakapan DM', inputSchema: { type: 'object', properties: { id: { type: 'string' }, limit: { type: 'number' }, cursor: { type: 'string' } }, required: ['id'] } },
          { name: 'send_dm_conversation', description: 'Kirim DM dalam percakapan terpadu; hasil tidak jelas ditandai unknown', inputSchema: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' } }, required: ['id','text'] } },
          { name: 'update_conversation', description: 'Ubah status percakapan open/done dan/atau tandai sudah dibaca', inputSchema: { type: 'object', properties: { id: { type: 'string' }, status: { type: 'string' }, read: { type: 'boolean' } }, required: ['id'] } },
          { name: 'list_saved_replies', description: 'Daftar saved replies', inputSchema: { type: 'object', properties: {} } },
          { name: 'create_saved_reply', description: 'Buat saved reply', inputSchema: { type: 'object', properties: { title: { type: 'string' }, text: { type: 'string' } }, required: ['title','text'] } },
          { name: 'list_automations', description: 'Daftar otomatisasi kata kunci komentar workspace', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'create_automation', description: 'Buat otomatisasi: komentar berisi kata kunci dibalas DM berisi tautan', inputSchema: { type: 'object', properties: { keyword: { type: 'string' }, dm_text: { type: 'string' }, reply: { type: 'string' }, link_url: { type: 'string' }, platform: { type: 'string' }, destination_id: { type: 'string' }, post_id: { type: 'string' }, match_type: { type: 'string' }, name: { type: 'string' }, public_reply_text: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['keyword','dm_text'] } },
          { name: 'update_automation', description: 'Edit otomatisasi kata kunci', inputSchema: { type: 'object', properties: { id: { type: 'string' }, keyword: { type: 'string' }, dm_text: { type: 'string' }, reply: { type: 'string' }, link_url: { type: 'string' }, platform: { type: 'string' }, destination_id: { type: 'string' }, post_id: { type: 'string' }, match_type: { type: 'string' }, enabled: { type: 'boolean' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'delete_automation', description: 'Hapus otomatisasi kata kunci', inputSchema: { type: 'object', properties: { id: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'automation_status', description: 'Status otomasi komentar: aturan, webhook, akun Instagram/Facebook, run terakhir', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'list_automation_runs', description: 'Riwayat hasil otomasi komentar (terkirim/gagal/dilewati)', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' }, automation_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'test_automation', description: 'Uji kering aturan kata kunci tanpa mengirim DM', inputSchema: { type: 'object', properties: { text: { type: 'string' }, keyword: { type: 'string' }, match_type: { type: 'string' }, dm_text: { type: 'string' }, link_url: { type: 'string' }, public_reply_text: { type: 'string' } }, required: ['text','keyword'] } },
          { name: 'run_automations', description: 'Periksa komentar terbaru dan jalankan otomatisasi kata kunci', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          ...analyticsTools,
          { name: 'list_workspaces', description: 'Daftar workspace milik pemilik API key', inputSchema: { type: 'object', properties: {} } },
          { name: 'create_workspace', description: 'Buat workspace untuk pemilik API key', inputSchema: { type: 'object', properties: { name: { type: 'string' }, colour: { type: 'string' }, timezone: { type: 'string' } }, required: ['name'] } },
          { name: 'list_workspace_members', description: 'Daftar anggota dan undangan pending workspace (workspace_id opsional, kosong = workspace utama)', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'invite_workspace_member', description: 'Undang anggota ke workspace lewat email (hanya pemilik). Mengembalikan tautan undangan 7 hari; email terkirim hanya bila pengirim email terkonfigurasi', inputSchema: { type: 'object', properties: { email: { type: 'string' }, role: { type: 'string', enum: ['admin','member'] }, workspace_id: { type: 'string' } }, required: ['email'] } },
          { name: 'create_connect_link', description: 'Buat tautan Connect with a link per platform (meta/facebook/instagram, threads, tiktok, youtube) untuk workspace milik pemilik API key. Klien menyambungkan akunnya tanpa login BeresKonten; akun tersimpan milik workspace pembuat. single_use bawaan true, expires_hours bawaan 72', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, workspace_id: { type: 'string' }, single_use: { type: 'boolean' }, reusable: { type: 'boolean' }, expires_hours: { type: 'number' }, expires_at: { type: 'string' }, label: { type: 'string' } }, required: ['platform'] } },
          { name: 'list_connect_links', description: 'Daftar tautan sambung milik pemilik API key beserta status pending/used/revoked/expired', inputSchema: { type: 'object', properties: {} } },
          { name: 'revoke_connect_link', description: 'Cabut tautan sambung milik pemilik API key', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name:'list_webhooks',description:'Daftar webhook tersamar',inputSchema:{ type:'object',properties:{ profile_id:{type:'string'},limit:{type:'integer'},cursor:{type:'string'} } } },
          { name:'get_webhook',description:'Konfigurasi webhook tanpa secret',inputSchema:{ type:'object',properties:{ id:{type:'string'} },required:['id'] } },
          { name:'list_webhook_deliveries',description:'Riwayat percobaan pengiriman tanpa payload atau URL',inputSchema:{ type:'object',properties:{ id:{type:'string'},limit:{type:'integer'},cursor:{type:'string'} },required:['id'] } },
          { name:'get_idea',description:'Ambil satu ide',inputSchema:{ type:'object',properties:{ id:{type:'string'} },required:['id'] } },
          { name:'get_link',description:'Ambil satu tautan singkat',inputSchema:{ type:'object',properties:{ id:{type:'string'} },required:['id'] } },
          { name:'get_automation',description:'Ambil satu aturan otomasi',inputSchema:{ type:'object',properties:{ id:{type:'string'} },required:['id'] } },
          { name:'get_reply',description:'Status balasan keluar DM/otomasi dari state lokal',inputSchema:{ type:'object',properties:{ id:{type:'string'} },required:['id'] } },
          { name:'get_instagram_contact',description:'Kontak Instagram dari percakapan DM tersinkronisasi',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},platform_id:{type:'string'} },required:['account_id','platform_id'] } },
          { name:'tiktok_creator_info',description:'Info kreator dan opsi privasi TikTok resmi',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'tiktok_publishing_limit',description:'Batas durasi/privasi TikTok dan status audit',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'tiktok_music',description:'Kemampuan musik TikTok resmi',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'tiktok_videos',description:'Riwayat video TikTok resmi',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},cursor:{type:'string'},limit:{type:'integer'} },required:['account_id'] } },
          { name:'tiktok_video',description:'Satu video dan insight TikTok resmi',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},video_id:{type:'string'} },required:['account_id','video_id'] } },
          { name:'tiktok_publish_status',description:'Status publish TikTok dan keamanan retry',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},publish_id:{type:'string'} },required:['account_id','publish_id'] } },
          { name:'tiktok_business_status',description:'Status konfigurasi dan koneksi TikTok Business',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'tiktok_business_comments',description:'Komentar video TikTok lewat Accounts API',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},video_id:{type:'string'},include_replies:{type:'boolean'},cursor:{type:'string'},limit:{type:'integer'} },required:['account_id','video_id'] } },
          { name:'tiktok_business_reply_comment',description:'Balas komentar TikTok lewat Accounts API',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},video_id:{type:'string'},comment_id:{type:'string'},text:{type:'string'} },required:['account_id','video_id','comment_id','text'] } },
          { name:'tiktok_business_like_comment',description:'Sukai atau batal sukai komentar TikTok',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},comment_id:{type:'string'},action:{type:'string',enum:['LIKE','UNLIKE']} },required:['account_id','comment_id'] } },
          { name:'tiktok_business_hide_comment',description:'Sembunyikan atau tampilkan komentar TikTok',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},video_id:{type:'string'},comment_id:{type:'string'},action:{type:'string',enum:['HIDE','UNHIDE']} },required:['account_id','video_id','comment_id'] } },
          { name:'tiktok_business_delete_comment',description:'Hapus komentar milik akun TikTok',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},comment_id:{type:'string'} },required:['account_id','comment_id'] } },
          { name:'tiktok_business_account_insights',description:'Insight akun TikTok Business',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},start_date:{type:'string'},end_date:{type:'string'} },required:['account_id'] } },
          { name:'tiktok_business_video_insights',description:'Insight video TikTok Business',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},video_id:{type:'string'},cursor:{type:'string'},limit:{type:'integer'} },required:['account_id'] } },
          { name:'tiktok_business_audience',description:'Demografi follower TikTok Business',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},start_date:{type:'string'},end_date:{type:'string'} },required:['account_id'] } },
          { name:'shopee_seller_status',description:'Status konfigurasi dan toko Shopee Seller',inputSchema:{ type:'object',properties:{} } },
          { name:'shopee_seller_shops',description:'Daftar toko Shopee Seller tersambung',inputSchema:{ type:'object',properties:{} } },
          { name:'shopee_seller_shop_info',description:'Info toko Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'} },required:['shop_id'] } },
          { name:'shopee_seller_products',description:'Produk Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},operation:{type:'string'},params:{type:'object'} },required:['shop_id'] } },
          { name:'shopee_seller_orders',description:'Order Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},operation:{type:'string'},params:{type:'object'} },required:['shop_id'] } },
          { name:'shopee_seller_logistics',description:'Logistik Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},operation:{type:'string'},params:{type:'object'} },required:['shop_id'] } },
          { name:'shopee_seller_payment',description:'Escrow payout dan dompet Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},operation:{type:'string'},params:{type:'object'} },required:['shop_id'] } },
          { name:'shopee_seller_discounts',description:'Diskon Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},operation:{type:'string'},params:{type:'object'} },required:['shop_id'] } },
          { name:'shopee_seller_returns',description:'Retur Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},operation:{type:'string'},params:{type:'object'} },required:['shop_id'] } },
          { name:'shopee_seller_chat_status',description:'Status izin Chat API Shopee Seller',inputSchema:{ type:'object',properties:{} } },
          { name:'shopee_seller_chat_conversations',description:'Daftar percakapan chat Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},sync:{type:'boolean'} },required:['shop_id'] } },
          { name:'shopee_seller_chat_messages',description:'Pesan percakapan Shopee Seller',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},conversation_id:{type:'string'},sync:{type:'boolean'} },required:['shop_id','conversation_id'] } },
          { name:'shopee_seller_chat_draft',description:'Buat draf balasan Shopee yang wajib disetujui manusia',inputSchema:{ type:'object',properties:{ shop_id:{type:'string'},conversation_id:{type:'string'},to_id:{type:'string'},message_type:{type:'string',enum:['text','image','item','order']},content:{type:'object'} },required:['shop_id','to_id','message_type','content'] } },
          { name:'tiktok_audience',description:'Statistik akun TikTok resmi, demografi bila tersedia',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'tiktok_insight_history',description:'Snapshot harian statistik TikTok resmi dan delta',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},from:{type:'string'},to:{type:'string'},limit:{type:'integer'} },required:['account_id'] } },
          { name:'tiktok_best_times',description:'Jam terbaik TikTok dari riwayat resmi dengan skor dan confidence',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},timezone:{type:'string'},days:{type:'integer'} },required:['account_id'] } },
          { name:'tiktok_history',description:'Riwayat post TikTok dengan asal eksternal atau BeresKonten',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},cursor:{type:'string'},limit:{type:'integer'} },required:['account_id'] } },
          { name:'tiktok_platform_posts',description:'Post TikTok eksternal dan BeresKonten untuk kalender',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},account_ids:{type:'string'},workspace_id:{type:'string'},from:{type:'string'},to:{type:'string'},limit:{type:'integer'},external_only:{type:'boolean'} } } },
          { name:'tiktok_creator_lookup',description:'Status akses lookup kreator TikTok One',inputSchema:{ type:'object',properties:{ handle:{type:'string'} } } },
          { name:'account_publishing_limit',description:'Batas/kuota terbit resmi akun TikTok/Instagram/Facebook/Threads/YouTube',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'account_history',description:'Riwayat post resmi akun TikTok/Instagram/Facebook/Threads/YouTube',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},cursor:{type:'string'},limit:{type:'integer'} },required:['account_id'] } },
          { name:'account_best_times',description:'Jam terbaik akun dari riwayat post resmi',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},timezone:{type:'string'},days:{type:'integer'} },required:['account_id'] } },
          { name:'platform_posts',description:'Post eksternal dan BeresKonten lintas TikTok/Instagram/Facebook/Threads/YouTube',inputSchema:{ type:'object',properties:{ account_id:{type:'string'},account_ids:{type:'string'},workspace_id:{type:'string'},platform:{type:'string'},from:{type:'string'},to:{type:'string'},limit:{type:'integer'},external_only:{type:'boolean'} } } },
          { name:'instagram_stories',description:'Story Instagram aktif 24 jam',inputSchema:{ type:'object',properties:{ account_id:{type:'string'} },required:['account_id'] } },
          { name:'facebook_posts',description:'Post Fanspage ternormalisasi',inputSchema:{ type:'object',properties:{ destination_id:{type:'string'},cursor:{type:'string'},limit:{type:'integer'} } } },
          { name: 'create_webhook', description: 'Daftarkan webhook nonaktif tanpa kunci. Aktifkan lewat dasbor atau REST.', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
          { name: 'cancel_scheduled', description: 'Batalkan post terjadwal', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'delete_post', description: 'Hapus post', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'get_post', description: 'Detail post', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'update_post', description: 'Ubah post', inputSchema: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' } }, required: ['id'] } },
          { name: 'retry_delivery', description: 'Coba lagi pengiriman gagal', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'check_api_quota', description: 'Cek kuota API/terbit per tujuan (Fanspage, Instagram, Threads)', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'best_times', description: 'Jam posting workspace (quick pick jadwal)', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'get_profile', description: 'Profil dan preferensi pemilik API key: mode creator/developer, timezone, Google terhubung', inputSchema: { type: 'object', properties: {} } },
          { name: 'update_profile', description: 'Ubah nama, mode (creator/developer), timezone, preferensi', inputSchema: { type: 'object', properties: { name: { type: 'string' }, mode: { type: 'string', enum: ['creator','developer'] }, timezone: { type: 'string' }, preferences: { type: 'object' } } } },
          { name: 'list_posting_times', description: 'Daftar jam posting workspace', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'set_posting_times', description: 'Simpan sekaligus jam posting workspace (menggantikan yang lama)', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' }, times: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, time: { type: 'string' } }, required: ['time'] } } }, required: ['times'] } },
          { name: 'add_posting_time', description: 'Tambah satu jam posting workspace', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' }, label: { type: 'string' }, time: { type: 'string' } }, required: ['time'] } },
          { name: 'delete_posting_time', description: 'Hapus jam posting workspace (id atau HH:MM)', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' }, id: { type: 'string' } }, required: ['id'] } },
          { name: 'next_queue_slot', description: 'Slot antrean berikutnya menurut jam posting dan timezone workspace', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' } } } },
          { name: 'upload_media_url', description: 'Tambah media dari URL publik HTTPS tanpa menyalin byte (berfungsi tanpa R2)', inputSchema: { type: 'object', properties: { url: { type: 'string' }, workspace_id: { type: 'string' }, filename: { type: 'string' }, content_type: { type: 'string' }, size_bytes: { type: 'number' }, alt_text: { type: 'string' }, width: { type: 'number' }, height: { type: 'number' } }, required: ['url'] } },
          { name: 'reply_comment', description: 'Balas komentar; platform facebook/instagram/threads', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, id: { type: 'string' }, comment_id: { type: 'string' }, post_id: { type: 'string' }, text: { type: 'string' }, destination_id: { type: 'string' } }, required: ['text'] } },
          { name: 'send_dm', description: 'Kirim DM Facebook/Instagram ke penerima', inputSchema: { type: 'object', properties: { platform: { type: 'string' }, recipient_id: { type: 'string' }, conversation_id: { type: 'string' }, destination_id: { type: 'string' }, text: { type: 'string' } }, required: ['text'] } },
          { name:'preview_account_move',description:'Pratinjau pindah akun antar-profile',inputSchema:{type:'object',properties:{account_id:{type:'string'},profile_id:{type:'string'}},required:['account_id']} },
          { name:'move_account',description:'Pindah akun ke profile lain milik pemilik yang sama',inputSchema:{type:'object',properties:{account_id:{type:'string'},profile_id:{type:'string'}},required:['account_id','profile_id']} },
          { name:'activate_account',description:'Aktifkan akun tersuspensi batas paket',inputSchema:{type:'object',properties:{account_id:{type:'string'},replace_account_id:{type:'string'}},required:['account_id']} },
          { name: 'disconnect_account', description: 'Putuskan akun lokal. Token dihapus bila tidak dipakai tujuan lain. Cabut izin di platform asal.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'delete_idea', description: 'Hapus ide', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'delete_link', description: 'Hapus link', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'delete_webhook', description: 'Hapus webhook', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'list_profiles', description: 'Daftar profil/workspace', inputSchema: { type: 'object', properties: {} } },
          { name: 'posts_count', description: 'Jumlah post terjadwal total dan per akun', inputSchema: { type: 'object', properties: {} } },
          { name: 'cancel_scheduled_posts', description: 'Keluarkan satu akun dari semua post terjadwalnya (maks 500, has_more berarti panggil lagi)', inputSchema: { type: 'object', properties: { account_id: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' } }, required: ['account_id'] } },
          { name: 'retry_post', description: 'Coba lagi target post yang gagal dan aman diulang; unknown/sending ditolak', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'remove_post', description: 'Hapus post selesai dari riwayat BeresKonten; post di platform tetap ada', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },

          { name: 'sync_threads_account', description: 'Sinkronkan akun Threads terhubung jadi tujuan posting', inputSchema: { type: 'object', properties: {} } },
          { name: 'threads_profile', description: 'Profil akun Threads terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_threads_posts', description: 'Daftar post Threads akun terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'threads_insights', description: 'Insights akun Threads (views, likes, replies, reposts, quotes, followers)', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, metric: { type: 'string' } } } },
          { name: 'threads_post_insights', description: 'Insights satu post Threads', inputSchema: { type: 'object', properties: { post_id: { type: 'string' }, metric: { type: 'string' } }, required: ['post_id'] } },
          { name: 'threads_replies', description: 'Balasan/komentar pada post Threads', inputSchema: { type: 'object', properties: { post_id: { type: 'string' }, destination_id: { type: 'string' }, limit: { type: 'number' } }, required: ['post_id'] } },
          { name: 'reply_threads', description: 'Balas post Threads', inputSchema: { type: 'object', properties: { post_id: { type: 'string' }, text: { type: 'string' }, media_url: { type: 'string' }, destination_id: { type: 'string' } }, required: ['post_id','text'] } },
          { name: 'threads_mentions', description: 'Mention akun Threads (butuh scope threads_manage_mentions)', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'threads_quota', description: 'Kuota terbit Threads 24 jam', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'instagram_profile', description: 'Profil akun Instagram terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_instagram_media', description: 'Daftar media Instagram akun terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'instagram_insights', description: 'Insights akun Instagram', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, metric: { type: 'string' }, period: { type: 'string' } } } },
          { name: 'instagram_media_insights', description: 'Insights satu media Instagram', inputSchema: { type: 'object', properties: { media_id: { type: 'string' }, metric: { type: 'string' }, destination_id: { type: 'string' } }, required: ['media_id'] } },
          { name: 'instagram_comments', description: 'Komentar Instagram, semua media terbaru atau satu media_id', inputSchema: { type: 'object', properties: { media_id: { type: 'string' }, destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'reply_instagram_comment', description: 'Balas komentar Instagram (butuh instagram_manage_comments)', inputSchema: { type: 'object', properties: { comment_id: { type: 'string' }, text: { type: 'string' }, destination_id: { type: 'string' } }, required: ['comment_id','text'] } },
          { name: 'instagram_quota', description: 'Kuota terbit Instagram 24 jam', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'schedule_post', description: 'Jadwalkan post yang sudah dibuat', inputSchema: { type: 'object', properties: { id: { type: 'string' }, scheduled_at: { type: 'string' } }, required: ['id','scheduled_at'] } },
          { name: 'get_post_status', description: 'Status post dan pengiriman per tujuan', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },

          { name: 'sync_youtube_channel', description: 'Sinkronkan channel YouTube terhubung jadi tujuan posting', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'youtube_channel', description: 'Info channel YouTube terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_youtube_videos', description: 'Daftar video channel YouTube', inputSchema: { type: 'object', properties: { limit: { type: 'number' }, destination_id: { type: 'string' } } } },
          { name: 'youtube_video_status', description: 'Status dan statistik satu video YouTube', inputSchema: { type: 'object', properties: { video_id: { type: 'string' }, destination_id: { type: 'string' } }, required: ['video_id'] } },
          { name: 'youtube_insights', description: 'Insights channel YouTube 28 hari (butuh scope yt-analytics.readonly)', inputSchema: { type: 'object', properties: { start_date: { type: 'string' }, end_date: { type: 'string' }, metrics: { type: 'string' }, destination_id: { type: 'string' } } } },
          { name: 'youtube_comments', description: 'Komentar video/channel YouTube', inputSchema: { type: 'object', properties: { video_id: { type: 'string' }, limit: { type: 'number' }, destination_id: { type: 'string' } } } },
          { name: 'reply_youtube_comment', description: 'Balas komentar YouTube (butuh scope youtube.force-ssl)', inputSchema: { type: 'object', properties: { comment_id: { type: 'string' }, text: { type: 'string' }, destination_id: { type: 'string' } }, required: ['comment_id','text'] } },
          { name: 'youtube_quota', description: 'Info kuota unit YouTube API', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'sync_linkedin_account', description: 'Sinkronkan profil LinkedIn (dan Page bila Community Management API disetujui) jadi tujuan posting', inputSchema: { type: 'object', properties: {} } },
          { name: 'linkedin_profile', description: 'Profil LinkedIn terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_linkedin_posts', description: 'Daftar postingan LinkedIn tujuan (butuh r_member_social terbatas atau r_organization_social untuk Page)', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'linkedin_insights', description: 'Insights LinkedIn: statistik Page, atau ringkasan suka/komentar bila post_id diisi; profil pribadi tidak punya API analytics terbuka', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, post_id: { type: 'string' } } } },
          { name: 'linkedin_publishing_limit', description: 'Status jujur LinkedIn: konfigurasi, scope diminta vs diberikan, batas 3000, kuota null', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'linkedin_audience', description: 'Audiens Page LinkedIn resmi; profil pribadi tidak tersedia', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_linkedin_organization_comments', description: 'Komentar organisasi LinkedIn satu post (post_id wajib)', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, post_id: { type: 'string' }, limit: { type: 'number' } }, required: ['post_id'] } },
          { name: 'create_linkedin_organization_comment', description: 'Komentar sebagai Page organisasi LinkedIn', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, post_id: { type: 'string' }, text: { type: 'string' }, parent_comment_id: { type: 'string' } }, required: ['post_id','text'] } },
          { name: 'pinterest_publishing_limit', description: 'Status jujur Pinterest termasuk boards:write dan tier akses', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'pinterest_audience', description: 'Follower/monthly views + analytics Pinterest resmi', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'create_pinterest_board', description: 'Buat board Pinterest; hanya bila boards:write diaktifkan konfigurasi dan diberikan koneksi', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, name: { type: 'string' }, description: { type: 'string' }, privacy: { type: 'string', enum: ['PUBLIC','PROTECTED','SECRET'] } }, required: ['name'] } },
          { name: 'sync_pinterest_account', description: 'Sinkronkan akun dan board Pinterest jadi tujuan posting (satu tujuan per board)', inputSchema: { type: 'object', properties: {} } },
          { name: 'pinterest_profile', description: 'Profil Pinterest terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_pinterest_boards', description: 'Daftar board Pinterest terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'list_pinterest_pins', description: 'Daftar Pin pada board tujuan Pinterest', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'pinterest_insights', description: 'Analytics Pinterest akun bisnis 28 hari, atau satu Pin bila pin_id diisi', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, pin_id: { type: 'string' }, start_date: { type: 'string' }, end_date: { type: 'string' }, metric_types: { type: 'string' } } } },
          { name: 'create_pinterest_affiliate_pin', description: 'Buat draf/terjadwal Pin affiliate Shopee ke board Pinterest; link Shopee divalidasi, disclosure affiliate ditambah bila belum ada, klaim absolut ditolak. Trial pending: belum membuktikan connect/posting live', inputSchema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, destination_id: { type: 'string' }, media_url: { type: 'string' }, link_url: { type: 'string' }, alt_text: { type: 'string' }, scheduled_at: { type: 'string' }, queue: { type: 'boolean' } }, required: ['title','description','destination_id','media_url','link_url'] } },
          { name: 'sync_x_account', description: 'Sinkronkan akun X terhubung (OAuth2 PKCE) jadi tujuan posting; posting X berbayar pay-per-use dari kredit app pemilik', inputSchema: { type: 'object', properties: {} } },
          { name: 'x_status', description: 'Status konfigurasi X; belum dikonfigurasi bila X_CLIENT_ID kosong', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'x_profile', description: 'Profil akun X terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_x_posts', description: 'History post akun X sendiri; read berbayar per resource dari kredit app', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' }, pagination_token: { type: 'string' } } } },
          { name: 'list_x_mentions', description: 'Mention ke akun X terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'x_insights', description: 'Metrik publik profil/post X sejauh izin resmi; metrik non-publik dinyatakan tidak tersedia bila ditolak', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, post_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'x_quota', description: 'Kuota, tarif pay-per-use, dan usage X bila bearer app dipasang; saldo kredit hanya di developer console X', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'x_cost_estimate', description: 'Estimasi biaya per post/thread X (USD 0,015 tanpa URL, USD 0,20 berisi URL) tanpa pembayaran', inputSchema: { type: 'object', properties: { text: { type: 'string' }, thread_parts: { type: 'array', items: { type: 'object' } }, reply_to_id: { type: 'string' } } } },
          { name: 'reply_x_post', description: 'Balas post X; reply ke pihak lain dibatasi aturan self-serve X dan berbayar dari kredit app', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, reply_to_id: { type: 'string' }, text: { type: 'string' } }, required: ['reply_to_id','text'] } },
          { name: 'sync_telegram_account', description: 'Validasi ulang bot/chat Telegram destination (getChat/getChatMember); connect bot baru lewat form /auth/telegram/start, token bot tidak pernah jadi argumen MCP', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } }, required: ['destination_id'] } },
          { name: 'telegram_status', description: 'Status bot/chat Telegram destination', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'telegram_history', description: 'Metadata chat Telegram + delivery lokal; Bot API tidak menyediakan history channel umum', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'telegram_insights', description: 'Jumlah member Telegram + delivery lokal; view post tidak tersedia di Bot API', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'reply_telegram_message', description: 'Balas pesan di channel/group Telegram destination', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, reply_to_id: { type: 'string' }, text: { type: 'string' } }, required: ['reply_to_id','text'] } },
          { name: 'sync_discord_account', description: 'Sinkronkan channel Discord yang dapat diposting bot jadi tujuan posting', inputSchema: { type: 'object', properties: { guild_id: { type: 'string' } } } },
          { name: 'discord_status', description: 'Status konfigurasi Discord; belum dikonfigurasi bila app/bot kosong', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'discord_profile', description: 'Profil pengguna Discord terhubung', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_discord_guilds', description: 'Guild pengguna Discord dan apakah bot sudah masuk', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'list_discord_channels', description: 'Channel Discord tersinkron yang dapat diposting bot', inputSchema: { type: 'object', properties: {} } },
          { name: 'list_discord_posts', description: 'Pesan channel Discord yang dapat dibaca bot; isi pesan orang lain dapat kosong tanpa Message Content intent', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, limit: { type: 'number' }, before: { type: 'string' } } } },
          { name: 'discord_insights', description: 'Member approximasi guild + reaksi Discord; view guild tidak tersedia resmi', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' } } } },
          { name: 'reply_discord_message', description: 'Balas pesan di channel Discord destination tanpa mention bawaan', inputSchema: { type: 'object', properties: { destination_id: { type: 'string' }, reply_to_id: { type: 'string' }, text: { type: 'string' } }, required: ['reply_to_id','text'] } },
          { name: 'list_shopee_affiliate_products', description: 'Daftar produk Shopee Affiliate tersimpan di workspace (link manual dari Shopee atau offer OpenAPI), dengan link pendek BeresKonten dan jumlah klik', inputSchema: { type: 'object', properties: { workspace_id: { type: 'string' }, status: { type: 'string', enum: ['active','archived','all'] }, search: { type: 'string' }, page: { type: 'number' }, limit: { type: 'number' } } } },
          { name: 'create_shopee_affiliate_product', description: 'Simpan produk Shopee Affiliate: nama, harga, persen komisi, media_url, product_url Shopee, affiliate_url resmi dari Shopee Affiliate (opsional, bisa menyusul), sub_id. Link pendek BeresKonten dibuat otomatis bila affiliate_url ada. BeresKonten tidak mengarang link affiliate', inputSchema: { type: 'object', properties: { name: { type: 'string' }, price_idr: { type: 'number' }, commission_percent: { type: 'number' }, estimated_commission_idr: { type: 'number' }, media_url: { type: 'string' }, product_url: { type: 'string' }, affiliate_url: { type: 'string' }, sub_id: { type: 'string' }, sub_ids: { type: 'array', items: { type: 'string' } }, shop_name: { type: 'string' }, notes: { type: 'string' }, short_slug: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['name','product_url'] } },
          { name: 'update_shopee_affiliate_product', description: 'Edit produk Shopee Affiliate tersimpan (termasuk mengisi affiliate_url resmi yang baru dibuat di Shopee)', inputSchema: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, price_idr: { type: 'number' }, commission_percent: { type: 'number' }, estimated_commission_idr: { type: 'number' }, media_url: { type: 'string' }, product_url: { type: 'string' }, affiliate_url: { type: 'string' }, sub_id: { type: 'string' }, sub_ids: { type: 'array', items: { type: 'string' } }, status: { type: 'string', enum: ['active','archived'] }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'delete_shopee_affiliate_product', description: 'Hapus produk Shopee Affiliate tersimpan; link pendek tetap hidup kecuali delete_short_link=true', inputSchema: { type: 'object', properties: { id: { type: 'string' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'shopee_affiliate_product_stats', description: 'Statistik klik produk affiliate lewat link pendek BeresKonten per hari', inputSchema: { type: 'object', properties: { id: { type: 'string' }, days: { type: 'number' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'shopee_affiliate_product_to_post', description: 'Buat draf post multi-platform dari produk affiliate: teks berisi link pendek BeresKonten dan disclosure affiliate otomatis, link_url langsung ke Shopee untuk Pinterest', inputSchema: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' }, title: { type: 'string' }, media_url: { type: 'string' }, alt_text: { type: 'string' }, destination_ids: { type: 'array', items: { type: 'string' } }, caption_variants: { type: 'object' }, workspace_id: { type: 'string' } }, required: ['id'] } },
          { name: 'shopee_credentials_status', description: 'Status kredensial Shopee Affiliate OpenAPI milik user (App ID tersamar, secret tidak pernah ditampilkan)', inputSchema: { type: 'object', properties: {} } },
          { name: 'shopee_product_offers', description: 'Cari offer produk lewat Shopee Affiliate OpenAPI productOfferV2 (butuh App ID/secret user yang disetujui Shopee; error diteruskan jujur, fallback link manual)', inputSchema: { type: 'object', properties: { keyword: { type: 'string' }, shop_id: { type: 'number' }, item_id: { type: 'number' }, product_cat_id: { type: 'number' }, sort_type: { type: 'number' }, is_ams_offer: { type: 'boolean' }, is_key_seller: { type: 'boolean' }, page: { type: 'number' }, limit: { type: 'number' } } } },
          { name: 'shopee_generate_short_link', description: 'Buat link affiliate resmi lewat Shopee Affiliate OpenAPI generateShortLink, opsional langsung disimpan ke produk (product_id)', inputSchema: { type: 'object', properties: { origin_url: { type: 'string' }, sub_id: { type: 'string' }, sub_ids: { type: 'array', items: { type: 'string' } }, product_id: { type: 'string' } }, required: ['origin_url'] } },
          { name: 'shopee_import_offer', description: 'Impor offer productOfferV2 jadi produk affiliate tersimpan (isi shop_id+item_id, atau offer langsung)', inputSchema: { type: 'object', properties: { shop_id: { type: 'number' }, item_id: { type: 'number' }, offer: { type: 'object' }, sub_id: { type: 'string' }, workspace_id: { type: 'string' } } } },
          { name: 'shopee_conversion_report', description: 'Laporan konversi Shopee Affiliate OpenAPI conversionReport untuk rentang waktu', inputSchema: { type: 'object', properties: { purchase_time_start: { type: 'string' }, purchase_time_end: { type: 'string' }, order_status: { type: 'string' }, scroll_id: { type: 'string' }, limit: { type: 'number' } }, required: ['purchase_time_start','purchase_time_end'] } },
          { name: 'delete_media', description: 'Hapus media milik user/workspace', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'list_api_keys', description: 'Daftar API key sendiri scope expiry last used revoked tanpa secret', inputSchema: { type: 'object', properties: {} } },
          { name: 'revoke_api_key', description: 'Cabut API key sendiri', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'create_qris_invoice', description: 'Buat invoice paket QRIS nominal unik (starter Rp9.900, basic Rp14.900, pro Rp19.900, agency Rp99.000 per bulan; months 1/3/6/12 diskon 0/7/10/17%). Paket aktif otomatis setelah pembayaran QRIS tepat nominal terkonfirmasi listener; QR merchant hanya tampil di detail invoice dashboard, jangan bayar bila QR tidak tampil atau nama merchant berbeda; gagal jujur bila secret listener atau QR merchant belum dipasang', inputSchema: { type: 'object', properties: { plan: { type: 'string', enum: ['starter','basic','pro','agency'] }, months: { type: 'number', enum: [1,3,6,12] }, expires_in_minutes: { type: 'number' } }, required: ['plan'] } },
          { name: 'list_qris_invoices', description: 'Daftar invoice QRIS milik pemilik API key (filter status pending/paid/expired)', inputSchema: { type: 'object', properties: { status: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'get_qris_invoice', description: 'Detail satu invoice QRIS milik pemilik API key', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'validate_voucher', description: 'Pratinjau diskon voucher untuk paket dan periode tanpa reservasi kuota', inputSchema: { type: 'object', properties: { code: { type: 'string' }, plan: { type: 'string' }, months: { type: 'number' } }, required: ['code','plan'] } },
          { name: 'create_billing_invoice', description: 'Buat invoice QRIS paket dengan voucher opsional; nominal unik dan aktivasi otomatis setelah listener mengonfirmasi pembayaran tepat; QR merchant hanya tampil di detail invoice dashboard dan invoice ditolak bila QR resmi belum dipasang', inputSchema: { type: 'object', properties: { plan: { type: 'string', enum: ['starter','basic','pro','agency'] }, months: { type: 'number', enum: [1,3,6,12] }, voucher_code: { type: 'string' }, expires_in_minutes: { type: 'number' } }, required: ['plan'] } },
          { name: 'list_billing_invoices', description: 'Daftar invoice billing milik pemilik API key termasuk diskon voucher dan status cancelled', inputSchema: { type: 'object', properties: { status: { type: 'string' }, limit: { type: 'number' } } } },
          { name: 'get_billing_invoice', description: 'Detail invoice billing milik pemilik API key', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
          { name: 'cancel_billing_invoice', description: 'Batalkan invoice billing pending milik pemilik API key dan bebaskan kuota voucher', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
        ];
        const reply = (result) => json({ jsonrpc: '2.0', id: rpc.id ?? null, result });
        if (rpc.method === 'initialize') return reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'bereskonten', version: '0.1.0' } });
        if (rpc.method === 'notifications/initialized') return new Response(null, { status: 202 });
        if (rpc.method === 'tools/list') return reply({ tools });
        if (rpc.method === 'tools/call') {
          const name = rpc.params?.name; let args = rpc.params?.arguments || {};
          const routes = { me: ['GET','/v1/me'], get_profile: ['GET','/v1/profile'], update_profile: ['PATCH','/v1/profile'], list_accounts: ['GET','/v1/accounts'], sync_meta_accounts: ['POST','/v1/accounts/sync-meta'], sync_threads_account: ['POST','/v1/accounts/sync-threads'], sync_youtube_channel: ['POST','/v1/accounts/sync-youtube'], sync_linkedin_account: ['POST','/v1/accounts/sync-linkedin'], linkedin_profile: ['GET','/v1/linkedin/profile'], list_linkedin_posts: ['GET','/v1/linkedin/posts'], linkedin_insights: ['GET','/v1/linkedin/insights'], sync_pinterest_account: ['POST','/v1/accounts/sync-pinterest'], pinterest_profile: ['GET','/v1/pinterest/profile'], list_pinterest_boards: ['GET','/v1/pinterest/boards'], list_pinterest_pins: ['GET','/v1/pinterest/pins'], pinterest_insights: ['GET','/v1/pinterest/insights'], linkedin_publishing_limit: ['GET','/v1/linkedin/publishing-limit'], linkedin_audience: ['GET','/v1/linkedin/audience'], list_linkedin_organization_comments: ['GET','/v1/linkedin/comments'], create_linkedin_organization_comment: ['POST','/v1/linkedin/comments'], pinterest_publishing_limit: ['GET','/v1/pinterest/publishing-limit'], pinterest_audience: ['GET','/v1/pinterest/audience'], create_pinterest_board: ['POST','/v1/pinterest/boards'], create_pinterest_affiliate_pin: ['POST','/v1/pinterest/affiliate-pins'], youtube_channel: ['GET','/v1/youtube/channel'], list_youtube_videos: ['GET','/v1/youtube/videos'], youtube_video_status: ['GET','/v1/youtube/video-status'], youtube_insights: ['GET','/v1/youtube/insights'], youtube_comments: ['GET','/v1/youtube/comments'], reply_youtube_comment: ['POST','/v1/youtube/reply'], youtube_quota: ['GET','/v1/youtube/quota'], threads_profile: ['GET','/v1/threads/profile'], list_threads_posts: ['GET','/v1/threads/posts'], threads_insights: ['GET','/v1/threads/insights'], threads_post_insights: ['GET','/v1/threads/post-insights'], threads_replies: ['GET','/v1/threads/replies'], reply_threads: ['POST','/v1/threads/reply'], threads_mentions: ['GET','/v1/threads/mentions'], threads_quota: ['GET','/v1/threads/quota'], instagram_profile: ['GET','/v1/instagram/profile'], list_instagram_media: ['GET','/v1/instagram/media'], instagram_insights: ['GET','/v1/instagram/insights'], instagram_media_insights: ['GET','/v1/instagram/media-insights'], instagram_comments: ['GET','/v1/instagram/comments'], reply_instagram_comment: ['POST','/v1/instagram/reply'], instagram_quota: ['GET','/v1/instagram/quota'], list_destinations: ['GET','/v1/destinations'], list_posts: ['GET','/v1/posts'], create_post: ['POST','/v1/posts'], list_comments: ['GET','/v1/comments'], list_ideas: ['GET','/v1/ideas'], create_idea: ['POST','/v1/ideas'], create_idea_column: ['POST','/v1/idea-columns'], list_links: ['GET','/v1/links'], create_link: ['POST','/v1/links'], calendar_posts: ['GET','/v1/calendar'], import_posts_csv: ['POST','/v1/posts/import-csv'], list_media: ['GET','/v1/media'], list_inbox: ['GET','/v1/inbox'], list_automations: ['GET','/v1/automations'], create_automation: ['POST','/v1/automations'], run_automations: ['POST','/v1/automations/run'], automation_status: ['GET','/v1/automations/status'], list_automation_runs: ['GET','/v1/automations/runs'], test_automation: ['POST','/v1/automations/test'], list_workspaces: ['GET','/v1/workspaces'], create_workspace: ['POST','/v1/workspaces'], create_connect_link: ['POST','/v1/connect-links'], list_connect_links: ['GET','/v1/connect-links'], list_webhooks: ['GET','/v1/webhooks'], create_webhook: ['POST','/v1/webhooks'], best_times: ['GET','/v1/insights/best-times'], upload_media_url: ['POST','/v1/media/from-url'], list_api_keys: ['GET','/v1/api-keys'], reply_comment: ['POST','/v1/comments/reply'], send_dm: ['POST','/v1/inbox/send'], list_profiles: ['GET','/v1/workspaces'], posts_count: ['GET','/v1/posts/counts'], list_shopee_affiliate_products: ['GET','/v1/shopee/products'], create_shopee_affiliate_product: ['POST','/v1/shopee/products'], shopee_credentials_status: ['GET','/v1/shopee/credentials'], shopee_product_offers: ['GET','/v1/shopee/product-offers'], shopee_generate_short_link: ['POST','/v1/shopee/generate-short-link'], shopee_import_offer: ['POST','/v1/shopee/products/import-offer'], shopee_conversion_report: ['GET','/v1/shopee/conversion-report'], sync_x_account: ['POST','/v1/accounts/sync-x'], x_status: ['GET','/v1/x/status'], x_profile: ['GET','/v1/x/profile'], list_x_posts: ['GET','/v1/x/posts'], list_x_mentions: ['GET','/v1/x/mentions'], x_insights: ['GET','/v1/x/insights'], x_quota: ['GET','/v1/x/quota'], x_cost_estimate: ['POST','/v1/x/cost-estimate'], reply_x_post: ['POST','/v1/x/reply'], sync_telegram_account: ['POST','/v1/accounts/sync-telegram'], telegram_status: ['GET','/v1/telegram/status'], telegram_history: ['GET','/v1/telegram/history'], telegram_insights: ['GET','/v1/telegram/insights'], reply_telegram_message: ['POST','/v1/telegram/reply'], sync_discord_account: ['POST','/v1/accounts/sync-discord'], discord_status: ['GET','/v1/discord/status'], discord_profile: ['GET','/v1/discord/profile'], list_discord_guilds: ['GET','/v1/discord/guilds'], list_discord_channels: ['GET','/v1/discord/channels'], list_discord_posts: ['GET','/v1/discord/posts'], discord_insights: ['GET','/v1/discord/insights'], reply_discord_message: ['POST','/v1/discord/reply'] };
          let route = analyticsRoute(name,args) || routes[name];
          if (['get_idea','get_link','get_automation','get_reply'].includes(name)) {
            const base = { get_idea:'/v1/ideas/', get_link:'/v1/links/', get_automation:'/v1/automations/', get_reply:'/v1/replies/' }[name];
            route = ['GET', base + encodeURIComponent(String(args.id || ''))];
           } else if (name.startsWith('tiktok_business_')) {
            const base = '/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/tiktok-business';
            const query = new URLSearchParams();
            for (const key of ['video_id','cursor','limit','start_date','end_date']) if (args[key] !== undefined) query.set(key, String(args[key]));
            if (args.include_replies) query.set('include_replies', 'true');
            const suffix = query.toString() ? '?'+query.toString() : '';
            if (name==='tiktok_business_status') route = ['GET',base+'/status'];
            else if (name==='tiktok_business_comments') route = ['GET',base+'/comments'+suffix];
            else if (name==='tiktok_business_reply_comment') route = ['POST',base+'/comments/reply'];
            else if (name==='tiktok_business_like_comment') route = ['POST',base+'/comments/like'];
            else if (name==='tiktok_business_hide_comment') route = ['POST',base+'/comments/hide'];
            else if (name==='tiktok_business_delete_comment') route = ['DELETE',base+'/comments/delete'];
            else if (name==='tiktok_business_account_insights') route = ['GET',base+'/insights/account'+suffix];
            else if (name==='tiktok_business_video_insights') route = ['GET',base+'/insights/videos'+suffix];
            else if (name==='tiktok_business_audience') route = ['GET',base+'/audience'+suffix];
          } else if (name.startsWith('shopee_seller_')) {
            if (name==='shopee_seller_status') route = ['GET','/v1/shopee-seller/status'];
            else if (name==='shopee_seller_shops') route = ['GET','/v1/shopee-seller/shops'];
            else if (name==='shopee_seller_chat_status') route = ['GET','/v1/shopee-seller/chat/status'];
            else if (name==='shopee_seller_chat_conversations') route = ['GET','/v1/shopee-seller/shops/'+encodeURIComponent(String(args.shop_id || ''))+'/chat/conversations'+(args.sync===false?'?sync=false':'')];
            else if (name==='shopee_seller_chat_messages') route = ['GET','/v1/shopee-seller/shops/'+encodeURIComponent(String(args.shop_id || ''))+'/chat/conversations/'+encodeURIComponent(String(args.conversation_id || ''))+'/messages'+(args.sync===false?'?sync=false':'')];
            else if (name==='shopee_seller_chat_draft') route = ['POST','/v1/shopee-seller/shops/'+encodeURIComponent(String(args.shop_id || ''))+'/chat/drafts'];
            else {
              const category = { shopee_seller_shop_info:'shop', shopee_seller_products:'products', shopee_seller_orders:'orders', shopee_seller_logistics:'logistics', shopee_seller_payment:'payment', shopee_seller_discounts:'discounts', shopee_seller_returns:'returns' }[name];
              const fallback = { shop:'info', products:'list', orders:'list', logistics:'channels', payment:'escrow-list', discounts:'list', returns:'list' }[category];
              const action = String(args.operation || fallback).replace(/[^a-z-]/g,'');
              const operation = SHOPEE_SELLER_OPERATIONS[category+'/'+action];
              if (operation) {
                const params = args.params && typeof args.params==='object' ? args.params : {};
                const q = new URLSearchParams();
                if (operation.method==='GET') for (const [k,v] of Object.entries(params)) {
                  if (Array.isArray(v)) for (const item of v) q.append(k,String(item));
                  else if (v!==undefined && v!==null) q.set(k,String(v));
                }
                route = [operation.method,'/v1/shopee-seller/shops/'+encodeURIComponent(String(args.shop_id || ''))+'/'+category+'/'+action+(q.toString()?'?'+q:'')];
                if (operation.method!=='GET') args = params;
              }
            }
          } else if (name.startsWith('tiktok_')) {
            const suffix = { tiktok_creator_info:'creator-info', tiktok_publishing_limit:'publishing-limit', tiktok_music:'music', tiktok_audience:'audience' }[name];
            if (suffix) route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/tiktok/'+suffix];
            else if (name==='tiktok_videos') route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/tiktok/videos'];
            else if (name==='tiktok_video') route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/tiktok/videos/'+encodeURIComponent(String(args.video_id || ''))];
            else if (name==='tiktok_publish_status') route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/tiktok/publish-status/'+encodeURIComponent(String(args.publish_id || ''))];
            else if (name==='tiktok_insight_history') { const q=new URLSearchParams(); for (const k of ['from','to','limit']) if(args[k]!==undefined)q.set(k,String(args[k])); route=['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/tiktok/insight-history'+(q.toString()?'?'+q:'')]; }
            else if (name==='tiktok_best_times') route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/best-times?timezone='+encodeURIComponent(String(args.timezone || 'Asia/Jakarta'))+'&days='+encodeURIComponent(String(args.days || 90))];
            else if (name==='tiktok_history') route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/history?limit='+encodeURIComponent(String(args.limit || 20))+(args.cursor?'&cursor='+encodeURIComponent(String(args.cursor)):'')];
            else if (name==='tiktok_platform_posts') { const q=new URLSearchParams(); for (const k of ['account_id','account_ids','workspace_id','from','to','limit']) if(args[k]!==undefined)q.set(k,String(args[k])); if(args.external_only)q.set('external_only','true'); route=['GET','/v1/platform-posts'+(q.toString()?'?'+q:'')]; }
            else if (name==='tiktok_creator_lookup') route = ['GET','/v1/tiktok/creators/lookup?handle='+encodeURIComponent(String(args.handle || ''))];
          } else if (name==='account_publishing_limit') {
            route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/publishing-limit'];
          } else if (name==='account_history') {
            route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/history?limit='+encodeURIComponent(String(args.limit || 25))+(args.cursor?'&cursor='+encodeURIComponent(String(args.cursor)):'')];
          } else if (name==='account_best_times') {
            route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/best-times?timezone='+encodeURIComponent(String(args.timezone || 'Asia/Jakarta'))+'&days='+encodeURIComponent(String(args.days || 90))];
          } else if (name==='platform_posts') {
            const q=new URLSearchParams(); for (const k of ['account_id','account_ids','workspace_id','platform','from','to','limit']) if(args[k]!==undefined)q.set(k,String(args[k])); if(args.external_only)q.set('external_only','true'); route=['GET','/v1/platform-posts'+(q.toString()?'?'+q:'')];
          } else if (name==='instagram_stories') {
            route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/stories'];
          } else if (name==='facebook_posts') {
            const q=new URLSearchParams(); for (const k of ['destination_id','cursor','limit']) if(args[k]!==undefined)q.set(k,String(args[k])); route=['GET','/v1/facebook/posts'+(q.toString()?'?'+q:'')];
          } else if (name==='get_instagram_contact') {
            route = ['GET','/v1/accounts/'+encodeURIComponent(String(args.account_id || ''))+'/contacts/'+encodeURIComponent(String(args.platform_id || ''))];
          } else if (name==='get_webhook' || name==='list_webhook_deliveries') {
            if (typeof args.id==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(args.id)) {
              route = ['GET','/v1/webhooks/'+args.id+(name==='get_webhook'?'':'/deliveries')];
            }
          }
          if (name==='create_webhook' && Object.keys(args).some(k=>k!=='url')) {
            return reply({isError:true,content:[{ type:'text',text:'Gunakan REST untuk aktivasi dan kunci tanda tangan.' }]});
          }
          if (name === 'list_posting_times' || name === 'set_posting_times' || name === 'add_posting_time') route = [name === 'list_posting_times' ? 'GET' : name === 'set_posting_times' ? 'PUT' : 'POST', `/v1/workspaces/${encodeURIComponent(args.workspace_id || 'main')}/posting-times`];
          if (name === 'delete_posting_time') route = ['DELETE', `/v1/workspaces/${encodeURIComponent(args.workspace_id || 'main')}/posting-times/${encodeURIComponent(args.id || '')}`];
          if (name === 'next_queue_slot') route = ['GET', `/v1/workspaces/${encodeURIComponent(args.workspace_id || 'main')}/queue/next`];
          if (name === 'list_workspace_members') route = ['GET', `/v1/workspaces/${encodeURIComponent(args.workspace_id || 'main')}/members`];
          if (name === 'invite_workspace_member') route = ['POST', `/v1/workspaces/${encodeURIComponent(args.workspace_id || 'main')}/invites`];
          if (name === 'revoke_connect_link') route = ['DELETE', `/v1/connect-links/${encodeURIComponent(args.id || '')}`];
          if (name === 'publish_post') route = ['POST', `/v1/posts/${encodeURIComponent(args.id || '')}/publish-now`]; if (name === 'schedule_post') route = ['POST', `/v1/posts/${encodeURIComponent(args.id || '')}/schedule`]; if (name === 'get_post_status') route = ['GET', `/v1/posts/${encodeURIComponent(args.id || '')}`]; if (name === 'cancel_scheduled') route = ['POST', `/v1/posts/${encodeURIComponent(args.id || '')}/cancel`]; if (name === 'get_post') route = ['GET', `/v1/posts/${encodeURIComponent(args.id || '')}`]; if (name === 'update_post') route = ['PATCH', `/v1/posts/${encodeURIComponent(args.id || '')}`]; if (name === 'retry_delivery') route = ['POST', `/v1/deliveries/${encodeURIComponent(args.id || '')}/retry`]; if (name === 'check_api_quota') route = ['GET', `/v1/accounts/${encodeURIComponent(args.id || '')}/quota`]; if (name === 'disconnect_account') route = ['DELETE', `/v1/accounts/${encodeURIComponent(args.id || '')}`]; if (name === 'delete_idea') route = ['DELETE', `/v1/ideas/${encodeURIComponent(args.id || '')}`]; if (name === 'update_idea') route = ['PATCH', `/v1/ideas/${encodeURIComponent(args.id || '')}`]; if (name === 'move_idea') route = ['POST', `/v1/ideas/${encodeURIComponent(args.id || '')}/move`]; if (name === 'idea_to_post') route = ['POST', `/v1/ideas/${encodeURIComponent(args.id || '')}/to-post`]; if (name === 'delete_link') route = ['DELETE', `/v1/links/${encodeURIComponent(args.id || '')}`]; if (name === 'update_link') route = ['PATCH', `/v1/links/${encodeURIComponent(args.id || '')}`]; if (name === 'link_stats') route = ['GET', `/v1/links/${encodeURIComponent(args.id || '')}/stats`]; if (name === 'update_automation') route = ['PATCH', `/v1/automations/${encodeURIComponent(args.id || '')}`]; if (name === 'delete_automation') route = ['DELETE', `/v1/automations/${encodeURIComponent(args.id || '')}`]; if (name === 'delete_webhook') route = ['DELETE', `/v1/webhooks/${encodeURIComponent(args.id || '')}`]; if (name === 'delete_post') route = ['DELETE', `/v1/posts/${encodeURIComponent(args.id || '')}`];
          if (name === 'preview_account_move') route = ['GET', `/v1/accounts/${encodeURIComponent(args.account_id || '')}/move-preview${args.profile_id ? '?profile_id='+encodeURIComponent(args.profile_id) : ''}`];
          if (name === 'move_account') route = ['POST', `/v1/accounts/${encodeURIComponent(args.account_id || '')}/move`];
          if (name === 'activate_account') route = ['POST', `/v1/accounts/${encodeURIComponent(args.account_id || '')}/activate`];
          if (name === 'retry_post') route = ['POST', `/v1/posts/${encodeURIComponent(args.id || '')}/retry`];
          if (name === 'remove_post') route = ['POST', `/v1/posts/${encodeURIComponent(args.id || '')}/remove`];
          if (name === 'delete_media') route = ['DELETE', `/v1/media/${encodeURIComponent(args.id || '')}`];
          if (name === 'media_usage') route = ['GET', '/v1/media/usage'];
          if (name === 'update_media') route = ['PATCH', `/v1/media/${encodeURIComponent(args.id || '')}`];
          if (name === 'bulk_delete_media') route = ['POST', '/v1/media/bulk-delete'];
          if (name === 'comment_counts') route = ['GET', '/v1/comments/counts'];
          if (name === 'sync_comments') route = ['POST', '/v1/comments/sync'];
          if (name === 'update_comment_status') route = ['PATCH', `/v1/comments/${encodeURIComponent(args.id || '')}`];
          if (name === 'resolve_comments') route = ['POST', '/v1/comments/resolve'];
          if (name === 'list_conversations') route = ['GET', '/v1/inbox/conversations'];
          if (name === 'list_dm_messages') route = ['GET', `/v1/inbox/conversations/${encodeURIComponent(args.id || '')}/messages`];
          if (name === 'send_dm_conversation') route = ['POST', `/v1/inbox/conversations/${encodeURIComponent(args.id || '')}/messages`];
          if (name === 'update_conversation') route = ['PATCH', `/v1/inbox/conversations/${encodeURIComponent(args.id || '')}`];
          if (name === 'list_saved_replies') route = ['GET', '/v1/inbox/saved-replies'];
          if (name === 'create_saved_reply') route = ['POST', '/v1/inbox/saved-replies'];
          if (name === 'revoke_api_key') route = ['DELETE', `/v1/api-keys/${encodeURIComponent(args.id || '')}`];
          if (name === 'create_qris_invoice') route = ['POST', '/v1/billing/qris-invoices'];
          if (name === 'list_qris_invoices') route = ['GET', '/v1/billing/qris-invoices'];
          if (name === 'get_qris_invoice') route = ['GET', `/v1/billing/qris-invoices/${encodeURIComponent(args.id || '')}`];
          if (name === 'validate_voucher') route = ['POST', '/v1/billing/vouchers/validate'];
          if (name === 'create_billing_invoice') route = ['POST', '/v1/billing/invoices'];
          if (name === 'list_billing_invoices') route = ['GET', '/v1/billing/invoices'];
          if (name === 'get_billing_invoice') route = ['GET', `/v1/billing/invoices/${encodeURIComponent(args.id || '')}`];
          if (name === 'cancel_billing_invoice') route = ['POST', `/v1/billing/invoices/${encodeURIComponent(args.id || '')}/cancel`];
          if (name === 'update_shopee_affiliate_product') route = ['PATCH', `/v1/shopee/products/${encodeURIComponent(args.id || '')}`];
          if (name === 'delete_shopee_affiliate_product') route = ['DELETE', `/v1/shopee/products/${encodeURIComponent(args.id || '')}`];
          if (name === 'shopee_affiliate_product_stats') route = ['GET', `/v1/shopee/products/${encodeURIComponent(args.id || '')}/stats`];
          if (name === 'shopee_affiliate_product_to_post') route = ['POST', `/v1/shopee/products/${encodeURIComponent(args.id || '')}/to-post`];
          if (!route) return json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32602, message: 'tool tidak dikenal' } });
          const innerUrl = new URL(route[1], url.origin);
          if (route[0] === 'GET') for (const [k, v] of Object.entries(args)) if (v !== undefined && v !== null) innerUrl.searchParams.set(k, String(v));
          const inner = await handleRequest(new Request(innerUrl, { method: route[0], headers: { authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' }, body: ['POST','PATCH','PUT'].includes(route[0]) ? JSON.stringify(args) : undefined }), env);
          const data = await inner.text();
          return reply({ content: [{ type: 'text', text: data }], isError: !inner.ok });
        }
        return json({ jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32601, message: 'method tidak dikenal' } });
      }

      if (path === '/dashboard/api-key' || path === '/dashboard/settings') {
        const sessionUser = await currentUser(env, request);
        if (!sessionUser) return new Response(null, { status: 302, headers: { location: '/login' } });
        request.__bkUser = sessionUser;
      }
      if (path === '/dashboard/api-key/revoke' && method === 'POST') {
        const sessionUser = await currentUser(env, request);
        if (!sessionUser) return new Response(null, { status: 302, headers: { location: '/login' } });
        await ensureBackendHardeningSchema(env);
        const form = await request.formData();
        const prefix = String(form.get('id') || '');
        if (/^[a-f0-9]{8}$/i.test(prefix)) {
          const { results } = await env.DB.prepare('SELECT id FROM api_keys WHERE user_id = ? AND substr(id,1,8) = ? LIMIT 2').bind(sessionUser.id, prefix).all();
          if (results.length === 1) await revokeApiKey(env, sessionUser.id, results[0].id);
        }
        return new Response(null, { status: 302, headers: { location: '/dashboard/api-key' } });
      }
      if (path === '/dashboard/api-key') {
        await ensureWorkspaceSchema(env); await ensureBackendHardeningSchema(env).catch(() => {});
        if (method === 'POST') {
          const form = await request.formData();
          const expiry = form.get('expires_at');
          if (expiry && (typeof expiry !== 'string' || !Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now())) return fail(400,'invalid_expires_at','Tanggal kedaluwarsa harus di masa depan.');
          let dashScopes = ['read', 'write'];
          const requestedScopes = form.getAll('scopes').flatMap((v) => String(v).split(',')).map((v) => v.trim()).filter(Boolean);
          if (requestedScopes.length) {
            try { dashScopes = validateScopes(requestedScopes); }
            catch (err) { return fail(400, 'invalid_scope', 'Izin kunci tidak valid.'); }
          }
          if (dashScopes.includes('admin') && !(await isSuperUserId(env, request.__bkUser.id))) {
            return fail(403, 'admin_scope_forbidden', 'Scope admin hanya untuk super admin BeresKonten');
          }
          const dashPlan = await planForUser(env, request.__bkUser.id).catch(() => null);
          if (dashPlan?.plan === 'free') return fail(403, 'plan_feature_locked', 'API dan MCP tersedia mulai paket Starter.');
          const id = crypto.randomUUID();
          const key = 'bk_' + [...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join('');
          const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map(b=>b.toString(16).padStart(2,'0')).join('');
          const inserted = await env.DB.prepare(`INSERT INTO api_keys (id, name, key_hash, user_id, scopes, expires_at, created_at) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM api_keys WHERE user_id = ? AND revoked_at IS NULL) < 20`).bind(id, safeKeyName(form.get('name')), digest, request.__bkUser.id, serializeScopes(dashScopes), expiry || null, now(), request.__bkUser.id).run();
          if (!inserted.meta?.changes) return fail(409,'api_key_limit_reached','Maksimal 20 API key aktif. Cabut yang tidak dipakai.');
          if (request.headers.get('accept') === 'application/json') return json({id,api_key:key},201);
          return new Response(shellPage({ title: 'API key baru', active: 'api-key', user: request.__bkUser, body: newKeyView(key,id) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
        }
        const { results } = await env.DB.prepare('SELECT id, name, scopes, expires_at, last_used_at, revoked_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').bind(request.__bkUser.id).all();
        return new Response(shellPage({ title: 'API key', active: 'api-key', user: request.__bkUser, body: keyListView(results) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }

      if (path === '/dashboard/settings' || path.startsWith('/dashboard/settings/')) {
        const me = request.__bkUser;
        const back = (q) => new Response(null, { status: 302, headers: { location: '/dashboard/settings?' + q } });
        const readBody = async () => (request.headers.get('content-type') || '').includes('application/json')
          ? await request.json().catch(() => ({}))
          : Object.fromEntries([...(await request.formData().catch(() => new FormData())).entries()]);
        if (method === 'POST') {
          if (!(await csrfGuard(env, request, url))) return fail(403, 'csrf_failed', 'Permintaan ditolak: asal form tidak cocok. Muat ulang halaman lalu coba lagi.');
          try {
            if (path === '/dashboard/settings/password') {
              const body = await readBody();
              await changePassword(env, me.id, body, me.session_storage_id || me.session_id);
              return back('ok=password-changed');
            }
            if (path === '/dashboard/settings/posting-times/delete') {
              const body = await readBody();
              await deletePostingTime(env, me.id, body.workspace_id || 'main', body.id || body.time);
              return back('ok=posting-times');
            }
            if (path === '/dashboard/settings/posting-times/add') {
              const body = await readBody();
              await addPostingTime(env, me.id, body.workspace_id || 'main', { label: body.label || '', time: body.time });
              return back('ok=posting-times');
            }
            const form = await request.formData().catch(() => null);
            const data = form ? Object.fromEntries([...form.entries()]) : await readBody();
            // Profil + mode + timezone + preferensi tersimpan per user.
            const profileInput = { ...data };
            delete profileInput.email; // email masuk tidak diganti dari form profil
            await updateProfile(env, me.id, profileInput);
            if (data.workspace_timezone) await updateWorkspaceTimezone(env, me.id, data.workspace_id || 'main', data.workspace_timezone);
            // Posting times workspace: field dinamis posting_time[]/posting_label[]
            // atau empat field lama morning/midday/afternoon/evening.
            let times = null;
            if (form && form.getAll('posting_time').length) {
              const labels = form.getAll('posting_label');
              times = form.getAll('posting_time').map((time, i) => ({ time: String(time), label: String(labels[i] || '') })).filter((t) => t.time);
            } else if (Array.isArray(data.posting_times)) times = data.posting_times;
            else if (['morning', 'midday', 'afternoon', 'evening'].some((k) => data[k])) {
              times = [['Morning', data.morning], ['Midday', data.midday], ['Afternoon', data.afternoon], ['Evening', data.evening]]
                .filter(([, time]) => time).map(([label, time]) => ({ label, time }));
            }
            if (times) await replacePostingTimes(env, me.id, data.workspace_id || 'main', times);
            return back('ok=1');
          } catch (err) {
            return back('error=' + (settingsErrors.has(err.code) ? err.code : 'save_failed'));
          }
        }
        const profile = await getProfile(env, me.id);
        const listed = await listPostingTimes(env, me.id, url.searchParams.get('workspace_id') || 'main');
        const byLabel = Object.fromEntries(listed.data.map((t) => [t.label.toLowerCase(), t.time]));
        const v = {
          ...profile.preferences, name: profile.name, email: profile.email,
          mode: profile.mode, timezone: profile.timezone,
          workspace_id: listed.workspace_id, workspace_timezone: listed.timezone,
          posting_times: listed.data, next_queue: await nextQueueSlot(env, me.id, listed.workspace_id).catch(() => null),
          morning: byLabel.morning || listed.data[0]?.time, midday: byLabel.midday || listed.data[1]?.time,
          afternoon: byLabel.afternoon || listed.data[2]?.time, evening: byLabel.evening || listed.data[3]?.time,
          provider: profile.provider, has_password: profile.has_password,
          google_connected: profile.google_connected, google_email: profile.google_email,
          error: url.searchParams.has('error') ? settingsErrors.get(url.searchParams.get('error')) || 'Perubahan belum terkonfirmasi. Periksa isian dan coba lagi.' : '',
        };
        return new Response(shellPage({ title: 'Pengaturan', active: 'settings', user: me, body: settingsView(me, v, url.searchParams.has('ok')) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }

      if (path.startsWith('/dashboard/')) {
        const dashUser = await currentUser(env, request);
        if (!dashUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      }
      if (path === '/dashboard/billing') return new Response(shellPage({ title: 'Langganan', active: 'billing', user: request.__bkUser, body: billingView(request.__bkUser, qrisListenerConfigured(env) && !!merchantConfig(env)) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (path === '/dashboard/affiliate') return new Response(shellPage({ title: 'Afiliasi', active: 'affiliate', user: request.__bkUser, body: affiliateView(await loadAttributions(env,request.__bkUser.id,url).catch(()=>null)) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (path === '/dashboard/accounts/disconnect' && method === 'POST') {
        const form = await request.formData();
        try {
          const removed = await disconnectAccount(env, request.__bkUser, String(form.get('id') || ''));
          return new Response(null, { status: 302, headers: { location: '/dashboard/accounts?ok=1&local='+(removed.connection_removed?'removed':'detached') } });
        } catch (err) {
          return new Response(null, { status: 302, headers: { location: '/dashboard/accounts?error=' + (settingsErrors.has(err.code) ? err.code : 'save_failed') } });
        }
      }
      if (path === '/dashboard/accounts/connect-link' && method === 'POST') {
        const form = await request.formData();
        const origin = trustedOrigin(request, url);
        try {
          // Otorisasi: createConnectLink hanya menerima workspace milik user ini.
          const created = await createConnectLink(env, request.__bkUser.id, {
            platform: form.get('platform'),
            workspace_id: form.get('workspace_id') || undefined,
            label: form.get('label') || undefined,
            expires_hours: form.get('expires_hours') || undefined,
            reusable: form.get('usage') === 'reusable',
          }, origin);
          const data = await listAccounts(env, request.__bkUser, {}).catch(() => ({ data: [], summary: {} }));
          const connect = {
            created_url: created.connect_url,
            links: await listConnectLinks(env, request.__bkUser.id).catch(() => []),
            workspaces: await listWorkspaces(env, request.__bkUser.id).catch(() => []),
            shopee_seller: await listShopeeSellerShops(env, request.__bkUser.id, await accessibleWorkspaces(env,request.__bkUser)).then((shops) => ({ ...shopeeSellerStatus(env, shops), shops })).catch(() => shopeeSellerStatus(env, [])),
          };
          return new Response(shellPage({ title: 'Akun sosial', active: 'accounts', user: request.__bkUser, body: accountsView(data, 'Tautan sambung berhasil dibuat. Salin sekarang, tautan hanya ditampilkan sekali.', connect) }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
        } catch (err) {
          return new Response(null, { status: 302, headers: { location: '/dashboard/accounts?error=' + (settingsErrors.has(err.code) ? err.code : 'save_failed') } });
        }
      }
      if (path === '/dashboard/accounts/connect-link/revoke' && method === 'POST') {
        const form = await request.formData();
        try {
          await revokeConnectLink(env, request.__bkUser.id, String(form.get('id') || ''));
          return new Response(null, { status: 302, headers: { location: '/dashboard/accounts?ok=link-revoked' } });
        } catch (err) {
          return new Response(null, { status: 302, headers: { location: '/dashboard/accounts?error=' + (settingsErrors.has(err.code) ? err.code : 'save_failed') } });
        }
      }
      if (path === '/dashboard/accounts') {
        const data = await listAccounts(env, request.__bkUser, {
          platform: url.searchParams.get('platform') || undefined,
          page: url.searchParams.get('page') || undefined,
          limit: url.searchParams.get('limit') || undefined,
          search: url.searchParams.get('search') || undefined,
          status: url.searchParams.get('status') || undefined,
        }).catch(() => ({ data: [], total: 0, page: 1, limit: 20, total_pages: 1, summary: {} }));
        const notice = url.searchParams.get('ok') === 'link-revoked' ? 'Tautan sambung berhasil dicabut.'
          : url.searchParams.get('local')==='removed' ? 'Koneksi dan token lokal dihapus. Cabut izin aplikasi di platform asal.'
          : url.searchParams.get('local')==='detached' ? 'Tujuan dilepas. Tidak ada token yang dihapus. Periksa koneksi bersama dan izin di platform asal.'
          : url.searchParams.get('ok') ? 'Akun berhasil diputuskan.' : accountNotice(url);
        const connect = {
          links: await listConnectLinks(env, request.__bkUser.id).catch(() => []),
          workspaces: await listWorkspaces(env, request.__bkUser.id).catch(() => []),
          shopee_seller: await listShopeeSellerShops(env, request.__bkUser.id, await accessibleWorkspaces(env,request.__bkUser)).then((shops) => ({ ...shopeeSellerStatus(env, shops), shops })).catch(() => shopeeSellerStatus(env, [])),
        };
        return new Response(shellPage({ title: 'Akun sosial', active: 'accounts', user: request.__bkUser, body: accountsView(data, notice, connect) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      if (path === '/dashboard/workspaces') {
        if (method === 'POST') {
          const form = await request.formData();
          try {
            await createWorkspace(env, request.__bkUser.id, { name: form.get('name'), colour: form.get('colour'), timezone: form.get('timezone') });
            return new Response(null, { status: 302, headers: { location: '/dashboard/workspaces?ok=1' } });
          } catch (err) {
            return new Response(null, { status: 302, headers: { location: '/dashboard/workspaces?error=' + (settingsErrors.has(err.code) ? err.code : 'save_failed') } });
          }
        }
        const workspaces = await listWorkspaces(env, request.__bkUser.id);
        const notice = url.searchParams.get('ok') ? 'Workspace berhasil dibuat.' : accountNotice(url);
        return new Response(shellPage({ title: 'Workspace', active: 'workspaces', user: request.__bkUser, body: workspacesView(workspaces, notice) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      if (path === '/dashboard/members' || path.startsWith('/dashboard/members/')) {
        const origin = trustedOrigin(request, url);
        if (method === 'POST') {
          const form = await request.formData();
          const wsId = form.get('workspace_id') || undefined;
          try {
            if (path === '/dashboard/members/invite') {
              const inv = await inviteMember(env, request.__bkUser, { workspaceId: wsId, email: form.get('email'), role: form.get('role'), origin });
              const data = await listMembers(env, request.__bkUser, inv.workspace_id);
              data.workspaces = await accessibleWorkspaces(env, request.__bkUser);
              data.notice = inv.note;
              data.invite_link = inv.invite_link;
              return new Response(shellPage({ title: 'Anggota', active: 'members', user: request.__bkUser, body: membersView(request.__bkUser, data) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
            }
            if (path === '/dashboard/members/revoke') await revokeInvite(env, request.__bkUser, wsId, form.get('invite_id'));
            else if (path === '/dashboard/members/remove') await removeMember(env, request.__bkUser, wsId, form.get('member_id'));
            else return fail(404, 'not_found', 'Halaman tidak ditemukan');
            return new Response(null, { status: 302, headers: { location: '/dashboard/members' + (wsId ? '?workspace_id=' + encodeURIComponent(wsId) : '') } });
          } catch (err) {
            return new Response(null, { status: 302, headers: { location: '/dashboard/members?error=' + (settingsErrors.has(err.code) ? err.code : 'save_failed') } });
          }
        }
        try {
          const data = await listMembers(env, request.__bkUser, url.searchParams.get('workspace_id') || undefined);
          data.workspaces = await accessibleWorkspaces(env, request.__bkUser);
          if (url.searchParams.has('error')) data.notice = accountNotice(url);
          return new Response(shellPage({ title: 'Anggota', active: 'members', user: request.__bkUser, body: membersView(request.__bkUser, data) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
        } catch (err) {
          return new Response(shellPage({ title: 'Anggota', active: 'members', user: request.__bkUser, body: membersView(request.__bkUser, { notice: 'Daftar anggota tidak tersedia. Periksa akses workspace dan muat ulang.' }) }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
        }
      }
      if (path === '/dashboard/media' && method === 'GET') {
        return new Response(shellPage({ title: 'Media', active: 'main-media', user: request.__bkUser, body: mediaPanel }),
          { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
      }
      if (path === '/dashboard/integrations') return new Response(shellPage({ title: 'Integrasi', active: 'integrations', user: request.__bkUser, body: integrationsView() }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (path === '/dashboard/mcp') return new Response(shellPage({ title: 'Hubungkan BeresKonten ke AI', active: 'mcp', user: request.__bkUser, body: mcpView() }), { headers: { 'content-type': 'text/html; charset=utf-8' } });

  
    const emailAuth = await handleEmailAuth(request, env, url, path);
    if (emailAuth) return emailAuth;
    const onboarding = await handleOnboarding(request, env, url, path);
    if (onboarding) return onboarding;
    const googleAuth = await handleGoogleAuth(request, env, url, path);
    if (googleAuth) return googleAuth;
    if (path === '/auth/meta/start') {
      const connectState = await connectAttemptState(env, request, url, 'meta');
      if (connectState === 'invalid') return connectInvalidPage();
      if (!connectState && !(await currentUser(env, request).catch(() => null))) {
        return new Response(null, { status: 302, headers: { location: '/login' } });
      }
      const metaState = connectState || crypto.randomUUID();
      const appId = env.META_APP_ID || '1602644126258566';
      const redirect = trustedOrigin(request, url) + '/auth/meta/callback';
      return new Response(null, { status: 302, headers: { location: 'https://www.facebook.com/v21.0/dialog/oauth?client_id=' + appId + '&redirect_uri=' + encodeURIComponent(redirect) + '&config_id=1535979755109242&response_type=code&state=' + encodeURIComponent(metaState), 'set-cookie': oauthStateCookie('bk_meta_state', metaState) } });
    }
    if (path === '/auth/meta/callback') {
      const connectCtx = await connectContext(env, request, url, 'meta');
      if (connectCtx?.invalid) return connectInvalidPage();
      if (!oauthStateOk(request, 'bk_meta_state', url)) {
        return new Response(metaCallbackPage({ ok: false, error: 'Sesi penyambungan tidak cocok atau kedaluwarsa. Coba lagi dari dashboard.' }), { status: 400, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      const metaUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !metaUser) {
        return new Response(null, { status: 302, headers: { location: '/login', 'set-cookie': oauthStateCookie('bk_meta_state', '', 0) } });
      }
      const code = url.searchParams.get('code');
      if (!code) { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, error: 'Kode tidak ada' }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
      const redirect = trustedOrigin(request, url) + '/auth/meta/callback';
      const res = await fetch('https://graph.facebook.com/v21.0/oauth/access_token', {
        method:'POST', redirect:'error', headers:{'content-type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({
          client_id:env.META_APP_ID || '1602644126258566', redirect_uri:redirect, client_secret:env.META_APP_SECRET || '', code
        })
      });
      const data = await res.json().catch(()=>({}));
      if (!res.ok || !data.access_token) { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, error: reconnectMessage }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)').run();
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN open_id TEXT').run(); } catch(e) {} try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN scope TEXT').run(); } catch(e) {} try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN user_id TEXT').run(); } catch(e) {}
      // The authorising person's app-scoped ID is distinct from Page and IG IDs.
      const identity = await graphGet('https://graph.facebook.com/v21.0/me?fields=id',data.access_token).catch(()=>null);
      const subject = providerId(identity?.id);
      if (!subject) {
        await failConnectAttempt(env,connectCtx);
        return callbackFailure(502,'sync_incomplete');
      }
      const metaConnId = crypto.randomUUID();
      await saveCallbackConnection(env, connectCtx, metaUser, metaConnId, 'meta',
        data.access_token, null, subject, data.scope, Date.now() + 5184000000);
      let synced = [];
      try { synced = await syncMetaDestinations(env, { accessToken: data.access_token, connectionId: metaConnId, ownerUserId: connectCtx?.ownerUserId || metaUser?.id || null, workspaceId: connectCtx?.workspaceId || null }); } catch (e) {
        if (e.code==='tenant_conflict') {
          await incompleteSync(env,connectCtx,metaConnId);
          return fail(409,e.code,e.message);
        }
      }
      if (!synced?.length) return incompleteSync(env, connectCtx, metaConnId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, metaConnId);
        return connectDoneResponse(env, connectCtx, 'meta', synced);
      }
      return new Response(metaCallbackPage({ ok: true, destinations: synced }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    if (path === '/auth/threads/start') {
      const connectState = await connectAttemptState(env, request, url, 'threads');
      if (connectState === 'invalid') return connectInvalidPage();
      if (!connectState && !(await currentUser(env, request).catch(() => null))) {
        return new Response(null, { status: 302, headers: { location: '/login' } });
      }
      const threadsState = connectState || crypto.randomUUID();
      const redirect = trustedOrigin(request, url) + '/auth/threads/callback';
      const scope = 'threads_basic,threads_content_publish,threads_manage_replies,threads_read_replies,threads_manage_insights,threads_manage_mentions,threads_keyword_search';
      return new Response(null, { status: 302, headers: { location: 'https://threads.net/oauth/authorize?client_id=' + (env.THREADS_APP_ID || '1014777031485905') + '&redirect_uri=' + encodeURIComponent(redirect) + '&scope=' + scope + '&response_type=code&state=' + encodeURIComponent(threadsState), 'set-cookie': oauthStateCookie('bk_th_state', threadsState) } });
    }
    if (path === '/auth/threads/callback') {
      const connectCtx = await connectContext(env, request, url, 'threads');
      if (connectCtx?.invalid) return connectInvalidPage();
      if (!oauthStateOk(request, 'bk_th_state', url)) {
        return new Response(metaCallbackPage({ ok: false, platform: 'Threads', error: 'Sesi penyambungan tidak cocok atau kedaluwarsa. Coba lagi dari dashboard.' }), { status: 400, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      const threadsUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !threadsUser) {
        return new Response(null, { status: 302, headers: { location: '/login', 'set-cookie': oauthStateCookie('bk_th_state', '', 0) } });
      }
      const threadsFail = async (error) => { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, platform: 'Threads', error }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); };
      const oauthError = url.searchParams.get('error_message') || url.searchParams.get('error_description') || url.searchParams.get('error');
      if (oauthError) return await threadsFail(reconnectMessage);
      const code = url.searchParams.get('code');
      if (!code) return await threadsFail('Kode Threads tidak ada. Coba hubungkan lagi.');
      if (!env.THREADS_APP_SECRET) return await threadsFail('Secret aplikasi Threads belum terpasang di server BeresKonten.');
      const redirect = trustedOrigin(request, url) + '/auth/threads/callback';
      const form = new URLSearchParams({ client_id: env.THREADS_APP_ID || '1014777031485905', client_secret: env.THREADS_APP_SECRET, grant_type: 'authorization_code', redirect_uri: redirect, code });
      const res = await fetch('https://graph.threads.net/oauth/access_token', { redirect:'error', method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) return await threadsFail(reconnectMessage);
      let token = data.access_token, expires = Date.now() + 3600000;
      try {
        const long = await (await fetch('https://graph.threads.net/access_token?grant_type=th_exchange_token&client_secret=' + encodeURIComponent(env.THREADS_APP_SECRET || '') + '&access_token=' + encodeURIComponent(token), {redirect:'error', cache:'no-store'})).json();
        if (long.access_token) { token = long.access_token; expires = Date.now() + (long.expires_in || 5184000) * 1000; }
      } catch (e) {}
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)').run();
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN updated_at TEXT').run(); } catch(e) {}
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN user_id TEXT').run(); } catch(e) {}
      const subject = providerId(data.user_id) ||
        providerId((await threadsGet('me?fields=id',token).catch(()=>null))?.id);
      if (!subject) return threadsFail(reconnectMessage);
      const threadsConnId = crypto.randomUUID();
      await saveCallbackConnection(env, connectCtx, threadsUser, threadsConnId, 'threads',
        token, null, subject, data.scope || data.permissions, expires);
      let synced = [];
      try { synced = await syncThreadsDestination(env, { accessToken: token, connectionId: threadsConnId, ownerUserId: connectCtx?.ownerUserId || threadsUser?.id || null, workspaceId: connectCtx?.workspaceId || null }); } catch (e) {}
      if (!synced?.length) return incompleteSync(env, connectCtx, threadsConnId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, threadsConnId);
        return connectDoneResponse(env, connectCtx, 'threads', synced);
      }
      return new Response(metaCallbackPage({ ok: true, platform: 'Threads', destinations: synced }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }

    if (path === '/auth/youtube/start') {
      const connectState = await connectAttemptState(env, request, url, 'youtube');
      if (connectState === 'invalid') return connectInvalidPage();
      const ytUser = connectState ? null : await currentUser(env, request).catch(() => null);
      if (!connectState && !ytUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      if (!env.GOOGLE_CLIENT_ID) return new Response(metaCallbackPage({ ok: false, platform: 'YouTube', error: { error_message: 'GOOGLE_CLIENT_ID belum dikonfigurasi di Worker.' } }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      const redirect = trustedOrigin(request, url) + '/auth/youtube/callback';
      const state = connectState || crypto.randomUUID();
      const auth = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(env.GOOGLE_CLIENT_ID) + '&redirect_uri=' + encodeURIComponent(redirect) + '&response_type=code&scope=' + encodeURIComponent(YT_SCOPES) + '&access_type=offline&prompt=consent&state=' + state;
      return new Response(null, { status: 302, headers: { location: auth, 'set-cookie': 'bk_yt_state=' + state + '; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax' } });
    }
    if (path === '/auth/youtube/callback') {
      const connectCtx = await connectContext(env, request, url, 'youtube');
      if (connectCtx?.invalid) return connectInvalidPage();
      const ytFail = async (msg) => { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, platform: 'YouTube', error: { error_message: msg } }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); };
      const cookieState = (request.headers.get('cookie') || '').match(/bk_yt_state=([^;]+)/)?.[1];
      if (!url.searchParams.get('code')) return await ytFail('Otorisasi dibatalkan atau belum diberikan. Coba hubungkan ulang.');
      if (!cookieState || cookieState !== url.searchParams.get('state')) return await ytFail('State OAuth tidak cocok, coba hubungkan ulang dari dashboard.');
      const ytUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !ytUser) return await ytFail('Sesi utama berakhir sebelum akun tersambung. Masuk lagi lalu ulangi dari dashboard.');
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return await ytFail('GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET belum dikonfigurasi di Worker.');
      const redirect = trustedOrigin(request, url) + '/auth/youtube/callback';
      const res = await fetch('https://oauth2.googleapis.com/token', { redirect:'error', method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirect, grant_type: 'authorization_code' }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) return await ytFail(reconnectMessage);
      if (!data.refresh_token) return await ytFail('Akses berkelanjutan belum diberikan. Periksa persetujuan Google dan hubungkan ulang.');
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN user_id TEXT').run(); } catch (e) {}
      const connId = crypto.randomUUID();
      await saveCallbackConnection(env, connectCtx, ytUser, connId, 'youtube',
        data.access_token, data.refresh_token, '', data.scope, Date.now() + (data.expires_in || 3600) * 1000);
      let synced = []; let syncError = null;
      try { synced = await syncYoutubeDestination(env, { accessToken: data.access_token, connectionId: connId, ownerUserId: connectCtx?.ownerUserId || ytUser?.id || null, workspaceId: connectCtx?.workspaceId || null }); } catch (e) { syncError = e.message; }
      if (syncError) { await env.DB.prepare('DELETE FROM connections WHERE id = ?').bind(connId).run().catch(() => {}); return await ytFail('Sinkronisasi channel gagal. Pastikan akun memiliki channel dan izin baca.'); }
      // Hubungkan ulang channel yang sama: buang koneksi lama milik user ini
      // yang tidak lagi dipakai destination mana pun.
      await env.DB.prepare(`DELETE FROM connections WHERE platform = 'youtube' AND id != ? AND open_id != ''
        AND open_id = (SELECT open_id FROM connections WHERE id = ?)
        AND COALESCE(user_id, '') = COALESCE((SELECT user_id FROM connections WHERE id = ?), '')
        AND id NOT IN (SELECT connection_id FROM destinations WHERE connection_id IS NOT NULL)`).bind(connId, connId, connId).run().catch(() => {});
      if (!synced?.length) return incompleteSync(env, connectCtx, connId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, connId);
        return connectDoneResponse(env, connectCtx, 'youtube', synced, ['bk_yt_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax']);
      }
      return new Response(metaCallbackPage({ ok: true, platform: 'YouTube', destinations: synced }), { headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': 'bk_yt_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
    }

    if (path === '/auth/linkedin/start') {
      const connectState = await connectAttemptState(env, request, url, 'linkedin');
      if (connectState === 'invalid') return connectInvalidPage();
      const liUser = connectState ? null : await currentUser(env, request).catch(() => null);
      if (!connectState && !liUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      if (!linkedinConfigured(env)) return new Response(metaCallbackPage({ ok: false, platform: 'LinkedIn', error: { error_message: 'App LinkedIn Developer belum dikonfigurasi di BeresKonten (LINKEDIN_CLIENT_ID/LINKEDIN_CLIENT_SECRET belum terpasang). Buat app di LinkedIn Developer Portal, aktifkan Sign In with LinkedIn using OpenID Connect + Share on LinkedIn, daftarkan redirect URI https://bereskonten.pages.dev/auth/linkedin/callback, lalu pasang client id/secret sebagai secret Worker.' } }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      const redirect = trustedOrigin(request, url) + '/auth/linkedin/callback';
      const state = connectState || crypto.randomUUID();
      return new Response(null, { status: 302, headers: { location: linkedinAuthUrl(env, redirect, state), 'set-cookie': 'bk_li_state=' + state + '; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax' } });
    }
    if (path === '/auth/linkedin/callback') {
      const connectCtx = await connectContext(env, request, url, 'linkedin');
      if (connectCtx?.invalid) return connectInvalidPage();
      const liFail = async (msg) => { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, platform: 'LinkedIn', error: { error_message: msg } }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); };
      const cookieState = (request.headers.get('cookie') || '').match(/bk_li_state=([^;]+)/)?.[1];
      if (!url.searchParams.get('code')) return await liFail('Otorisasi dibatalkan atau belum diberikan. Coba hubungkan ulang.');
      if (!cookieState || cookieState !== url.searchParams.get('state')) return await liFail('State OAuth tidak cocok, coba hubungkan ulang dari dashboard.');
      const liUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !liUser) return await liFail('Sesi utama berakhir sebelum akun tersambung. Masuk lagi lalu ulangi dari dashboard.');
      if (!linkedinConfigured(env)) return await liFail('App LinkedIn Developer belum dikonfigurasi di BeresKonten.');
      const redirect = trustedOrigin(request, url) + '/auth/linkedin/callback';
      let data;
      try { data = await linkedinExchangeCode(env, url.searchParams.get('code'), redirect); }
      catch (e) { return await liFail(reconnectMessage); }
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)').run();
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN updated_at TEXT').run(); } catch(e) {}
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN user_id TEXT').run(); } catch(e) {}
      const connId = crypto.randomUUID();
      await saveCallbackConnection(env, connectCtx, liUser, connId, 'linkedin',
        data.access_token, data.refresh_token, '', data.scope, Date.now() + (data.expires_in || 5184000) * 1000);
      let synced = []; let syncError = null;
      try {
        const out = await syncLinkedinDestinations(env, upsertDestination, { accessToken: data.access_token, connectionId: connId, scope: data.scope || null, ownerUserId: connectCtx?.ownerUserId || liUser?.id || null, workspaceId: connectCtx?.workspaceId || null });
        synced = out.destinations;
        if (out.profile?.sub) await env.DB.prepare('UPDATE connections SET open_id = ? WHERE id = ?').bind(String(out.profile.sub), connId).run().catch(() => {});
      } catch (e) { syncError = e.message; }
      if (syncError) return incompleteSync(env, connectCtx, connId);
      const clearState = 'bk_li_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
      if (!synced?.length) return incompleteSync(env, connectCtx, connId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, connId);
        return connectDoneResponse(env, connectCtx, 'linkedin', synced, [clearState]);
      }
      return new Response(metaCallbackPage({ ok: true, platform: 'LinkedIn', destinations: synced }), { headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': clearState } });
    }

    if (path === '/auth/pinterest/start') {
      const connectState = await connectAttemptState(env, request, url, 'pinterest');
      if (connectState === 'invalid') return connectInvalidPage();
      const pinUser = connectState ? null : await currentUser(env, request).catch(() => null);
      if (!connectState && !pinUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      if (!pinterestConfigured(env)) return new Response(metaCallbackPage({ ok: false, platform: 'Pinterest', error: { error_message: 'App Pinterest Developer belum dikonfigurasi di BeresKonten (PINTEREST_CLIENT_ID/PINTEREST_CLIENT_SECRET belum terpasang). Buat app di Pinterest Developer, daftarkan redirect URI https://bereskonten.pages.dev/auth/pinterest/callback, minta akses Trial lalu Standard, kemudian pasang client id/secret sebagai secret Worker.' } }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      const redirect = trustedOrigin(request, url) + '/auth/pinterest/callback';
      const state = connectState || crypto.randomUUID();
      return new Response(null, { status: 302, headers: { location: pinterestAuthUrl(env, redirect, state), 'set-cookie': 'bk_pin_state=' + state + '; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax' } });
    }
    if (path === '/auth/pinterest/callback') {
      const connectCtx = await connectContext(env, request, url, 'pinterest');
      if (connectCtx?.invalid) return connectInvalidPage();
      const pinFail = async (msg) => { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, platform: 'Pinterest', error: { error_message: msg } }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); };
      const cookieState = (request.headers.get('cookie') || '').match(/bk_pin_state=([^;]+)/)?.[1];
      if (!url.searchParams.get('code')) return await pinFail('Otorisasi dibatalkan atau belum diberikan. Coba hubungkan ulang.');
      if (!cookieState || cookieState !== url.searchParams.get('state')) return await pinFail('State OAuth tidak cocok, coba hubungkan ulang dari dashboard.');
      const pinUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !pinUser) return await pinFail('Sesi utama berakhir sebelum akun tersambung. Masuk lagi lalu ulangi dari dashboard.');
      if (!pinterestConfigured(env)) return await pinFail('App Pinterest Developer belum dikonfigurasi di BeresKonten.');
      const redirect = trustedOrigin(request, url) + '/auth/pinterest/callback';
      let data;
      try { data = await pinterestExchangeCode(env, url.searchParams.get('code'), redirect); }
      catch (e) { return await pinFail(reconnectMessage); }
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS connections (id TEXT PRIMARY KEY, platform TEXT, open_id TEXT, access_token TEXT, refresh_token TEXT, scope TEXT, expires_at TEXT, created_at TEXT)').run();
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN updated_at TEXT').run(); } catch(e) {}
      try { await env.DB.prepare('ALTER TABLE connections ADD COLUMN user_id TEXT').run(); } catch(e) {}
      const connId = crypto.randomUUID();
      await saveCallbackConnection(env, connectCtx, pinUser, connId, 'pinterest',
        data.access_token, data.refresh_token, '', data.scope, Date.now() + (data.expires_in || 2592000) * 1000);
      let synced = []; let syncError = null; let boardNote = null;
      try {
        const out = await syncPinterestDestinations(env, upsertDestination, { accessToken: data.access_token, connectionId: connId, ownerUserId: connectCtx?.ownerUserId || pinUser?.id || null, workspaceId: connectCtx?.workspaceId || null });
        synced = out.destinations; boardNote = out.board_note;
        if (out.profile?.username) await env.DB.prepare('UPDATE connections SET open_id = ? WHERE id = ?').bind(String(out.profile.username), connId).run().catch(() => {});
      } catch (e) { syncError = e.message; }
      if (syncError) return incompleteSync(env, connectCtx, connId);
      const clearState = 'bk_pin_state=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
      if (!synced?.length) return incompleteSync(env, connectCtx, connId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, connId);
        return connectDoneResponse(env, connectCtx, 'pinterest', synced, [clearState]);
      }
      return new Response(metaCallbackPage({ ok: true, platform: 'Pinterest', destinations: synced }), { headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': clearState } });
    }

    if (path === '/auth/x/start') {
      const connectState = await connectAttemptState(env, request, url, 'x');
      if (connectState === 'invalid') return connectInvalidPage();
      const xUser = connectState ? null : await currentUser(env, request).catch(() => null);
      if (!connectState && !xUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      if (!xConfigured(env)) return new Response(metaCallbackPage({ ok: false, platform: 'X', error: { error_message: 'X belum dikonfigurasi di BeresKonten (X_CLIENT_ID belum terpasang). Buat app di developer console X, daftarkan redirect URI /auth/x/callback, isi kredit pay-per-use, lalu pasang X_CLIENT_ID (dan X_CLIENT_SECRET bila confidential client) sebagai secret Worker. Posting X berbayar dari kredit app pemilik: estimasi USD 0,015/post tanpa URL dan USD 0,20/post berisi URL.' } }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (!tokenEncryptionKeyValid(env)) return callbackFailure(503, 'token_storage_unavailable');
      const redirect = trustedOrigin(request, url) + '/auth/x/callback';
      const state = connectState || crypto.randomUUID();
      const pkce = await xPkcePair();
      const headers = new Headers({ location: xAuthUrl(env, redirect, state, pkce.challenge) });
      headers.append('set-cookie', oauthStateCookie('bk_x_state', state));
      headers.append('set-cookie', oauthStateCookie('bk_x_verifier', pkce.verifier));
      return new Response(null, { status: 302, headers });
    }
    if (path === '/auth/x/callback') {
      const connectCtx = await connectContext(env, request, url, 'x');
      if (connectCtx?.invalid) return connectInvalidPage();
      const clearCookies = [oauthStateCookie('bk_x_state', '', 0), oauthStateCookie('bk_x_verifier', '', 0)];
      const xFail = async (msg) => { await failConnectAttempt(env, connectCtx); const h = new Headers({ 'content-type': 'text/html; charset=utf-8' }); for (const c of clearCookies) h.append('set-cookie', c); return new Response(metaCallbackPage({ ok: false, platform: 'X', error: { error_message: msg } }), { headers: h }); };
      if (!url.searchParams.get('code')) return await xFail('Otorisasi X dibatalkan atau belum diberikan. Coba hubungkan ulang.');
      const verifier = (request.headers.get('cookie') || '').match(/bk_x_verifier=([^;]+)/)?.[1];
      if (!verifier) return await xFail('Sesi PKCE X tidak ditemukan di browser ini. Mulai lagi dari dashboard di browser yang sama.');
      const xUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !xUser) return await xFail('Sesi utama berakhir sebelum akun X tersambung. Masuk lagi lalu ulangi dari dashboard.');
      if (!xConfigured(env)) return await xFail('X belum dikonfigurasi di BeresKonten (X_CLIENT_ID belum terpasang).');
      const redirect = trustedOrigin(request, url) + '/auth/x/callback';
      let data;
      try { data = await xExchangeCode(env, url.searchParams.get('code'), redirect, decodeURIComponent(verifier)); }
      catch (e) { return await xFail(reconnectMessage); }
      const connId = crypto.randomUUID();
      try {
        await saveCallbackConnection(env, connectCtx, xUser, connId, 'x',
          data.access_token, data.refresh_token, '', data.scope, Date.now() + (data.expires_in || 7200) * 1000);
      } catch (e) { return callbackSaveFailure(env, connectCtx, 'x', e); }
      let synced = [];
      try {
        const out = await syncXDestination(env, upsertDestination, { accessToken: data.access_token, connectionId: connId, ownerUserId: connectCtx?.ownerUserId || xUser?.id || null, workspaceId: connectCtx?.workspaceId || null });
        synced = out.destinations;
        if (out.profile?.id) await env.DB.prepare('UPDATE connections SET open_id = ? WHERE id = ?').bind(String(out.profile.id), connId).run().catch(() => {});
      } catch (e) { return incompleteSync(env, connectCtx, connId); }
      if (!synced?.length) return incompleteSync(env, connectCtx, connId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, connId);
        return connectDoneResponse(env, connectCtx, 'x', synced, clearCookies);
      }
      const h = new Headers({ 'content-type': 'text/html; charset=utf-8' });
      for (const c of clearCookies) h.append('set-cookie', c);
      return new Response(metaCallbackPage({ ok: true, platform: 'X', destinations: synced }), { headers: h });
    }
    if (path === '/auth/discord/start') {
      const connectState = await connectAttemptState(env, request, url, 'discord');
      if (connectState === 'invalid') return connectInvalidPage();
      const dcUser = connectState ? null : await currentUser(env, request).catch(() => null);
      if (!connectState && !dcUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      if (!discordConfigured(env)) return new Response(metaCallbackPage({ ok: false, platform: 'Discord', error: { error_message: 'Discord belum dikonfigurasi di BeresKonten (DISCORD_CLIENT_ID/DISCORD_CLIENT_SECRET/DISCORD_BOT_TOKEN belum lengkap). Buat aplikasi di Discord Developer Portal, aktifkan bot, daftarkan redirect URI /auth/discord/callback, lalu pasang ketiganya sebagai secret Worker.' } }), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (!tokenEncryptionKeyValid(env)) return callbackFailure(503, 'token_storage_unavailable');
      const redirect = trustedOrigin(request, url) + '/auth/discord/callback';
      const state = connectState || crypto.randomUUID();
      return new Response(null, { status: 302, headers: { location: discordAuthUrl(env, redirect, state), 'set-cookie': oauthStateCookie('bk_dc_state', state) } });
    }
    if (path === '/auth/discord/callback') {
      const connectCtx = await connectContext(env, request, url, 'discord');
      if (connectCtx?.invalid) return connectInvalidPage();
      const clearState = oauthStateCookie('bk_dc_state', '', 0);
      const dcFail = async (msg) => { await failConnectAttempt(env, connectCtx); return new Response(metaCallbackPage({ ok: false, platform: 'Discord', error: { error_message: msg } }), { headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': clearState } }); };
      if (!url.searchParams.get('code')) return await dcFail('Undangan bot Discord dibatalkan atau belum diberikan. Coba hubungkan ulang.');
      const dcUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !dcUser) return await dcFail('Sesi utama berakhir sebelum Discord tersambung. Masuk lagi lalu ulangi dari dashboard.');
      if (!discordConfigured(env)) return await dcFail('Discord belum dikonfigurasi di BeresKonten.');
      const redirect = trustedOrigin(request, url) + '/auth/discord/callback';
      let data;
      try { data = await discordExchangeCode(env, url.searchParams.get('code'), redirect); }
      catch (e) { return await dcFail(reconnectMessage); }
      const connId = crypto.randomUUID();
      try {
        await saveCallbackConnection(env, connectCtx, dcUser, connId, 'discord',
          data.access_token, data.refresh_token, '', data.scope, Date.now() + (data.expires_in || 604800) * 1000);
      } catch (e) { return callbackSaveFailure(env, connectCtx, 'discord', e); }
      let synced = [];
      try {
        const out = await syncDiscordDestinations(env, upsertDestination, {
          accessToken: data.access_token, connectionId: connId,
          guildIdHint: url.searchParams.get('guild_id') || null,
          ownerUserId: connectCtx?.ownerUserId || dcUser?.id || null, workspaceId: connectCtx?.workspaceId || null,
        });
        synced = out.destinations;
        const profile = await discordUserProfile(env, data.access_token).catch(() => null);
        if (profile?.id) await env.DB.prepare('UPDATE connections SET open_id = ? WHERE id = ?').bind(String(profile.id), connId).run().catch(() => {});
      } catch (e) { return incompleteSync(env, connectCtx, connId); }
      if (!synced?.length) return incompleteSync(env, connectCtx, connId);
      if (connectCtx) {
        if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, connId);
        return connectDoneResponse(env, connectCtx, 'discord', synced, [clearState]);
      }
      return new Response(metaCallbackPage({ ok: true, platform: 'Discord', destinations: synced }), { headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': clearState } });
    }
    if (path === '/auth/telegram/start' && method === 'GET') {
      const connectState = await connectAttemptState(env, request, url, 'telegram');
      if (connectState === 'invalid') return connectInvalidPage();
      const tgUser = connectState ? null : await currentUser(env, request).catch(() => null);
      if (!connectState && !tgUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      const attemptId = connectState ? connectState.slice(5) : '';
      return page('Hubungkan Telegram', `
        <p>Hubungkan <strong>bot milikmu sendiri</strong> dari BotFather ke channel/group Telegram.
        Bot harus menjadi administrator channel dengan hak <em>post messages</em>, atau anggota group yang boleh mengirim pesan.
        Token bot disimpan terenkripsi dan tidak pernah ditampilkan lagi.</p>
        <form method="post" action="/auth/telegram/connect">
          <input type="hidden" name="connect_attempt" value="${attemptId}">
          <p><label>Token bot dari BotFather<br><input name="bot_token" type="password" required autocomplete="off" placeholder="123456789:AA..."></label></p>
          <p><label>Channel/group (@username, id numerik, atau tautan t.me publik)<br><input name="chat_id" required placeholder="@channelku"></label></p>
          <p><button class="primary" type="submit">Validasi &amp; hubungkan Telegram</button></p>
        </form>
        <p>Telegram Bot API tidak menyediakan history/view channel umum; BeresKonten hanya menampilkan metadata chat, jumlah member, dan delivery lokal.</p>`);
    }
    if (path === '/auth/telegram/connect' && method === 'POST') {
      const form = await request.formData().catch(() => null);
      const attemptId = String(form?.get('connect_attempt') || '');
      let connectCtx = null;
      if (attemptId) {
        const probe = new URL(url); probe.searchParams.set('state', 'bkcl_' + attemptId);
        connectCtx = await connectContext(env, request, probe, 'telegram');
        if (!connectCtx || connectCtx.invalid) return connectInvalidPage();
      }
      const tgUser = connectCtx ? null : await currentUser(env, request).catch(() => null);
      if (!connectCtx && !tgUser) return new Response(null, { status: 302, headers: { location: '/login' } });
      if (!tokenEncryptionKeyValid(env)) return callbackFailure(503, 'token_storage_unavailable');
      const connId = crypto.randomUUID();
      let savedConnection = false;
      try {
        const out = await connectTelegramBot(env, {
          token: String(form?.get('bot_token') || '').trim(),
          chatId: String(form?.get('chat_id') || '').trim(),
          saveConnection: async (_env, conn) => {
            const saved = await saveCallbackConnection(env, connectCtx, tgUser, connId, 'telegram',
              conn.accessToken, null, conn.externalId, conn.scope, null);
            savedConnection = true;
            return saved;
          },
          upsertDestination,
          opts: { ownerUserId: connectCtx?.ownerUserId || tgUser?.id || null, workspaceId: connectCtx?.workspaceId || null },
        });
        if (connectCtx) {
          if (!(await completeConnectAttempt(env, connectCtx))) return incompleteSync(env, connectCtx, connId);
          return connectDoneResponse(env, connectCtx, 'telegram', [out.destination]);
        }
        return new Response(metaCallbackPage({ ok: true, platform: 'Telegram', destinations: [out.destination] }),
          { headers: { 'content-type': 'text/html; charset=utf-8' } });
      } catch (e) {
        if (savedConnection) return incompleteSync(env, connectCtx, connId);
        // Validasi form gagal: attempt connect-link tetap hidup agar klien
        // bisa memperbaiki token/chat tanpa minta tautan baru.
        return page('Telegram belum tersambung', `<p role="alert">${String(e.message || 'Validasi Telegram gagal').replace(/[<>&"]/g, '')}</p>
          <p><a class="primary" href="/auth/telegram/start${attemptId ? '?connect_attempt=' + encodeURIComponent(attemptId) : ''}">Coba lagi</a></p>`);
      }
    }
    if (path === '/auth/logout') { await destroySession(env, request); const h = new Headers({ location: '/login' }); h.append('set-cookie', 'bk_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'); h.append('set-cookie', 'bk_tiktok_conn=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'); return new Response(null, { status: 302, headers: h }); }
      const brandAsset = brandAssetResponse(path); if (brandAsset) return brandAsset;
      if (path === '/googlef9f24a794e08daa6.html') return new Response('google-site-verification: googlef9f24a794e08daa6.html\n', { headers: { 'content-type': 'text/html; charset=utf-8' } });
      if (path === '/sitemap.xml') { const base='https://bereskonten.pages.dev'; const urls=['/','/login','/register','/terms','/privacy','/docs',...Object.keys(DOC_PAGES).filter(Boolean).map(s=>'/docs/'+s)]; const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(u=>`  <url><loc>${base}${u}</loc></url>`).join('\n')+'\n</urlset>\n'; return new Response(xml,{headers:{'content-type':'application/xml; charset=utf-8'}}); }
      if (path === '/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /dashboard\nDisallow: /dashboard/\nDisallow: /v1/\nDisallow: /auth/\nSitemap: https://bereskonten.pages.dev/sitemap.xml\n',{headers:{'content-type':'text/plain; charset=utf-8'}});
      if (path === '/health/cron') return cronProbe(request,env);
      if (path === '/health') return json({ ok: true, service: 'bereskonten', version: '0.1.0' });
      if (path === '/health/ready') { let db=false; try{db=Boolean(await env.DB.prepare('SELECT 1 AS ok').first());}catch{} const email=emailProviderStatus(env); const media=mediaStorageStatus(env); return json({ok:db,service:'bereskonten',version:'0.1.0',checks:{database:db,token_encryption_configured:tokenEncryptionKeyValid(env),email_configured:email.configured,email_provider:email.provider,media_storage_configured:media.configured,meta_webhook_configured:Boolean(env.META_WEBHOOK_VERIFY_TOKEN),qris_listener_configured:qrisListenerConfigured(env),pinterest_configured:Boolean(env.PINTEREST_CLIENT_ID&&env.PINTEREST_CLIENT_SECRET),tiktok_business_configured:tiktokBusinessConfig(env).configured,shopee_seller_configured:shopeeSellerConfig(env).configured,observability:observabilityReadiness(env)}},db?200:503); }
      const publicMedia=path.match(/^\/media\/([^/]+?)(?:\.(?:jpg|jpeg|png|webp|gif|avif))?$/); if(publicMedia&&(method==='GET'||method==='HEAD')) return serveMedia(env,decodeURIComponent(publicMedia[1]),{request});
      const accountSecurity = await handleAccountSecurity(request, env, url, path).catch((e) => fail(500, 'account_security_failed', 'Perubahan akun belum terkonfirmasi. Periksa kembali sebelum mencoba lagi.'));
      if (accountSecurity) return accountSecurity;
      const shortLink = path.match(/^\/l\/([^/]+)$/);
      if (shortLink && method === 'GET') return handleShortLink(env, request, decodeURIComponent(shortLink[1]));
      if (path === '/webhooks/tiktok-business') {
        if (method !== 'POST') return fail(405, 'method_not_allowed', 'Webhook TikTok Business hanya menerima POST');
        if (!tiktokBusinessConfig(env).configured) return fail(503, 'tiktok_business_not_configured', 'TikTok Business belum dikonfigurasi');
        const limited = await enforceRateLimit(env, request, { limit: 300, route: 'POST /webhooks/tiktok-business' }).catch(() => null);
        if (limited) return limited;
        const raw = await request.text();
        if (!(await verifyTikTokBusinessWebhook(env, raw, request.headers.get('tiktok-signature')))) {
          return fail(403, 'webhook_signature_failed', 'Tanda tangan webhook TikTok Business tidak valid');
        }
        let payload;
        try { payload = JSON.parse(raw); } catch { return fail(400, 'invalid_json', 'Body webhook bukan JSON'); }
        try { return json(await processTikTokBusinessWebhook(env, payload)); }
        catch (err) { return fail(err.status || 502, err.code || 'webhook_failed', err.message); }
      }
      if (path === '/webhooks/shopee-seller') {
        if (method !== 'POST') return fail(405, 'method_not_allowed', 'Webhook Shopee Seller hanya menerima POST');
        if (!shopeeSellerConfig(env).configured) return fail(503, 'shopee_seller_not_configured', 'Shopee Seller belum dikonfigurasi');
        const limited = await enforceRateLimit(env, request, { limit: 300, route: 'POST /webhooks/shopee-seller' }).catch(() => null);
        if (limited) return limited;
        const raw = await request.text();
        const callbackUrl = `${trustedOrigin(request, url)}/webhooks/shopee-seller`;
        if (!(await verifyShopeeSellerWebhook(env, callbackUrl, raw, request.headers.get('authorization')))) {
          return fail(403, 'webhook_signature_failed', 'Tanda tangan webhook Shopee Seller tidak valid');
        }
        let payload;
        try { payload = JSON.parse(raw); } catch { return fail(400, 'invalid_json', 'Body webhook bukan JSON'); }
        try { return json(await processShopeeSellerWebhook(env, payload, raw)); }
        catch (err) { return fail(err.status || 502, err.code || 'webhook_failed', err.message); }
      }
      if (path === '/webhooks/meta') {
        if (method === 'GET') {
          const mode = url.searchParams.get('hub.mode');
          const token = url.searchParams.get('hub.verify_token');
          const challenge = url.searchParams.get('hub.challenge') || '';
          if (mode === 'subscribe' && env.META_WEBHOOK_VERIFY_TOKEN && token === env.META_WEBHOOK_VERIFY_TOKEN) {
            return new Response(challenge, { headers: { 'content-type': 'text/plain' } });
          }
          return fail(403, 'webhook_verify_failed', 'Verifikasi webhook Meta gagal: META_WEBHOOK_VERIFY_TOKEN belum cocok');
        }
        if (method === 'POST') {
          const raw = await request.text();
          const check = await verifyMetaSignature(env, raw, request.headers.get('x-hub-signature-256'));
          if (!check.ok) return fail(403, 'webhook_signature_failed', check.reason);
          let payload = {};
          try { payload = JSON.parse(raw); } catch { return fail(400, 'invalid_json', 'Body webhook bukan JSON'); }
          const outcomes = [];
          if (!['instagram','page'].includes(payload.object)) return json({ok:true,outcomes});
          for (const entry of payload.entry || []) {
            const accountId = String(entry.id || '');
            const destPlatform = payload.object === 'instagram' ? 'instagram' : 'facebook';
            // Delayed and ambiguous events must not be routed to an arbitrary workspace.
            if (!accountId) continue;
            const {results:matches}=await env.DB.prepare(
              'SELECT * FROM destinations WHERE chat_id=? AND platform=? LIMIT 2'
            ).bind(accountId,destPlatform).all();
            if (matches.length>1) return fail(409,'tenant_conflict','Tujuan webhook tidak unik.');
            const [dest]=matches;
            // Legacy manual destinations have no provider-synced metadata.
            if (!dest?.connection_id || !dest.metadata || !dest.user_id) continue;
            const connection=await env.DB.prepare("SELECT 1 FROM connections WHERE id=? AND user_id=? AND platform='meta'")
              .bind(dest.connection_id,dest.user_id).first();
            if (!connection) continue;
            for (const change of entry.changes || []) {
              const v = change.value || {};
              const isComment = change.field === 'comments' || v.item === 'comment';
              if (isComment && (v.text || v.message)) {
                const platform = payload.object === 'instagram' ? 'instagram' : 'facebook';
                outcomes.push(...await processComment(env, {
                  id: v.id || v.comment_id, text: v.text || v.message, platform,
                  post_id: v.media?.id || v.post_id || null,
                  commenter_id: v.from?.id || null, commenter_name: v.from?.username || v.from?.name || null,
                  account_id: accountId, destination_id: dest?.id || null, workspace_id: dest?.workspace_id || null,
                  created_time: v.created_time ? new Date(v.created_time * 1000).toISOString() : null,
                }, ...automationCallbacks(env)));
              } else {
                await recordInboxEvent(env, { platform: payload.object, account_id: accountId, kind: change.field, payload: v });
              }
            }
            for (const msg of entry.messaging || []) {
              await recordInboxEvent(env, {
                platform: payload.object === 'instagram' ? 'instagram' : 'facebook',
                account_id: accountId, sender_id: msg.sender?.id || null,
                kind: msg.message ? 'message' : 'messaging', payload: msg,
              });
            }
          }
          return json({ ok: true, outcomes });
        }
      }
      // Webhook qris-listener: autentikasi tanda tangan HMAC/Standard
      // Webhooks di modul qris-payments, bukan API key/sesi. Tanpa secret
      // terpasang menjawab 503 jujur dan tidak memproses apa pun.
      if (path === '/webhooks/qris-listener') {
        if (method !== 'POST') return fail(405, 'method_not_allowed', 'Webhook QRIS listener hanya menerima POST');
        const limited = await enforceRateLimit(env, request, { limit: 120, route: 'POST /webhooks/qris-listener' }).catch(() => null);
        if (limited) return limited;
        return handleQrisListenerWebhook(env, request);
      }
      // Invoice QRIS juga bisa diakses sesi dashboard (selain API key di
      // bawah); POST sesi wajib lolos CSRF same-origin seperti dashboard.
      const isVoucherAdminPath = path === '/v1/billing/vouchers'
        || (/^\/v1\/billing\/vouchers\/[^/]+$/.test(path) && path !== '/v1/billing/vouchers/validate');
      if (isQrisBillingPath(path) || isBillingVoucherPath(path) || isVoucherAdminPath) {
        const sessionUser = await currentUser(env, request).catch(() => null);
        if (sessionUser && method === 'POST' && (path === '/v1/billing/qris-invoices' || path === '/v1/billing/invoices')
            && !merchantConfig(env)) {
          return fail(503, 'merchant_qr_unavailable', 'QR merchant resmi belum tersedia, invoice tidak dibuat. Jangan bayar ke QR dari sumber lain.');
        }
        if (sessionUser) {
          if (method === 'POST' && !(await csrfGuard(env, request, url))) return fail(403, 'csrf_failed', 'Permintaan ditolak: asal form tidak cocok. Muat ulang halaman lalu coba lagi.');
          const limited = await enforceRateLimit(env, request, { limit: 60, route: method + ' /v1/billing/qris-invoices' }).catch(() => null);
          if (limited) return limited;
          const billingBody = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
          if (isVoucherAdminPath) {
            // Kelola voucher: hanya sesi super admin (atau key admin milik
            // super admin di jalur API di bawah).
            if (!(await isSuperUserId(env, sessionUser.id))) return fail(403, 'super_admin_required', 'Khusus super admin BeresKonten');
            try {
              if (path === '/v1/billing/vouchers' && method === 'GET') return json({ data: await listVouchers(env, { limit: url.searchParams.get('limit') }) });
              if (path === '/v1/billing/vouchers' && method === 'POST') return json({ data: await createVoucher(env, billingBody) }, 201);
              const vm = path.match(/^\/v1\/billing\/vouchers\/([^/]+)$/);
              if (vm && method === 'DELETE') return json({ data: await deactivateVoucher(env, decodeURIComponent(vm[1])) });
              return fail(405, 'method_not_allowed', 'Method tidak didukung untuk voucher');
            } catch (err) { return fail(err.status || 400, err.code || 'voucher_failed', err.message); }
          }
          const billingArgs = { userId: sessionUser.id, method, path, body: billingBody, query: Object.fromEntries(url.searchParams) };
          return isBillingVoucherPath(path) ? handleBillingVoucherRequest(env, billingArgs) : handleQrisBillingRequest(env, billingArgs);
        }
      }
      // Middleware satu pintu semua /v1/admin/* (termasuk route admin yang
      // belum ada): rate limit, 401 tanpa login, 403 bukan super admin,
      // role dibaca dari database, CSRF untuk aksi sesi yang mengubah data.
      if (path === '/v1/admin' || path.startsWith('/v1/admin/')) {
        const limited = await enforceRateLimit(env, request, { limit: 60, route: method + ' /v1/admin/*' }).catch(() => null);
        if (limited) return limited;
        let adminBody = {};
        if (['POST', 'PATCH', 'PUT'].includes(method)) {
          const raw = await request.text().catch(() => '');
          if (raw.trim()) {
            try { adminBody = JSON.parse(raw); }
            catch { return fail(400, 'invalid_json', 'Body wajib JSON yang valid'); }
            if (!adminBody || typeof adminBody !== 'object' || Array.isArray(adminBody)) {
              return fail(400, 'invalid_json', 'Body wajib objek JSON');
            }
          }
        }
        const dispatchAdmin = async (user, authMethod) => {
          const gate = await requireSuperAdmin(env, request, {
            user, authMethod,
            csrfGuard: () => csrfGuard(env, request, url),
          });
          if (!gate.ok) return gate.response;
          if (path==='/v1/admin/operations/quarantine' || path==='/v1/admin/operations/reconcile') {
            const action=path.endsWith('/reconcile')?'reconcile':'quarantine';
            if (!holdRequestAllowed(request,authMethod,trustedOrigin(request,url),action))
              return fail(403,'forbidden','Akses ditolak.');
            if (!validHold(adminBody,action)) return fail(400,'invalid_hold','Konfirmasi diperlukan.');
            try {
              const limit=await enforceRateLimit(env,request,{limit:5,windowSeconds:60,
                route:'admin.operations.'+action,apiKeyId:user.id,failClosed:true});
              if (limit) return limit;
              await ensureAdminSchema(env);
              const resolve=action==='reconcile'?reconcile:quarantine;
              return await resolve(env.DB,user.id,adminBody) ? json({ok:true}) :
                fail(409,'state_changed','Status telah berubah. Muat ulang panel.');
            } catch { return fail(503,'hold_unavailable','Periksa audit sebelum mencoba lagi.'); }
          }
          return handleAdminRequest(env, {
            user, authMethod, method, path, body: adminBody,
            csrfGuard: () => csrfGuard(env, request, url),
            query: Object.fromEntries(url.searchParams),
          });
        };
        const adminSessionUser = await currentUser(env, request).catch(() => null);
        if (adminSessionUser) return dispatchAdmin(adminSessionUser, 'session');
        const presented = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
        if (!presented) return dispatchAdmin(null, 'api_key');
        if (env.BERESKONTEN_API_KEY && presented === env.BERESKONTEN_API_KEY) {
          return fail(403, 'super_admin_required', 'Khusus super admin BeresKonten');
        }
        await ensureWorkspaceSchema(env); await ensureBackendHardeningSchema(env).catch(() => {});
        const digest = await sha256(presented);
        const found = await env.DB.prepare('SELECT * FROM api_keys WHERE key_hash = ?').bind(digest).first().catch(() => null);
        if (!found) return fail(401, 'unauthorized', 'Header Authorization: Bearer <api_key> wajib dan harus benar');
        const authz = checkApiKeyRecord(found, 'admin');
        if (!authz.ok) return fail(authz.status || 403, authz.code || 'api_key_forbidden', authz.message || 'API key tidak diizinkan');
        if (!found.user_id) return fail(403, 'super_admin_required', 'Khusus super admin BeresKonten');
        if (await isUserDisabled(env, found.user_id)) return fail(403, 'account_disabled', 'Akun ini dinonaktifkan oleh admin BeresKonten');
        await touchApiKeyLastUsed(env, found.id, { lastUsedAt: found.last_used_at }).catch(() => {});
        const keyOwner = await env.DB.prepare('SELECT id, email FROM users WHERE id = ?').bind(found.user_id).first().catch(() => null);
        return dispatchAdmin(keyOwner || { id: found.user_id }, 'api_key');
      }
      if (path === '/v1/openapi.json') { if (method !== 'GET' && method !== 'HEAD') return fail(405, 'method_not_allowed', 'OpenAPI hanya bisa dibaca'); return json(buildOpenApi(url.origin)); }
      // REST /v1 selalu wajib API key. Key dari dashboard terikat user
      // pemiliknya; key lama/master tanpa user tidak bisa akses data per-user.
      let apiUserId = null;
      if (path.startsWith('/v1/') && path !== '/v1/openapi.json') {
        const presented = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
        if (env.BERESKONTEN_API_KEY && presented === env.BERESKONTEN_API_KEY) {
          apiUserId = null;
        } else {
          await ensureWorkspaceSchema(env); await ensureBackendHardeningSchema(env).catch(() => {});
          const digest = presented ? await sha256(presented) : '';
          const found = presented ? await env.DB.prepare('SELECT * FROM api_keys WHERE key_hash = ?').bind(digest).first() : null;
          if (!found) return fail(401, 'unauthorized', 'Header Authorization: Bearer <api_key> wajib dan harus benar');
          if ((found.workspace_id || found.profile_id) &&
              (/^\/v1\/webhooks(?:\/|$)/.test(path) || /^\/v1\/profiles\/[^/]+\/connect-links$/.test(path))) {
            return fail(403,'owner_key_required','Gunakan API key pemilik.');
          }
          const requiredScope = path === '/v1/errors' || path === '/v1/errors/summary' || (path === '/v1/api-keys' || path.startsWith('/v1/api-keys/')) && method !== 'GET' && method !== 'HEAD' || (path === '/v1/billing/vouchers' || path.startsWith('/v1/billing/vouchers/')) && path !== '/v1/billing/vouchers/validate' ? 'admin' : (method === 'GET' || method === 'HEAD' ? 'read' : 'write');
          const authz = checkApiKeyRecord(found, requiredScope);
          if (!authz.ok) return fail(authz.status || 403, authz.code || 'api_key_forbidden', authz.message || 'API key tidak diizinkan');
          if (found.user_id && await isUserDisabled(env, found.user_id)) {
            return fail(403, 'account_disabled', 'Akun ini dinonaktifkan oleh admin BeresKonten');
          }
          if (found.user_id) {
            const owner = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(found.user_id).first().catch(() => null);
            if (!owner) return fail(401, 'unauthorized', 'API key tidak berlaku');
            const plan = await planForUser(env, found.user_id).catch(() => null);
            if (plan?.plan === 'free') return fail(403, 'plan_feature_locked', 'API dan MCP tersedia mulai paket Starter. Paket Gratis tetap bisa memakai dashboard.');
          }
          apiUserId = found.user_id || null;
          await touchApiKeyLastUsed(env, found.id, { lastUsedAt: found.last_used_at }).catch(() => {});
          const limited = await enforceRateLimit(env, request, { limit: 120, route: method + ' /v1/*', apiKeyId: found.id }).catch(() => null);
          if (limited) return limited;
        }
      }
      if (path.startsWith('/v1/') && path !== '/v1/openapi.json' && path !== '/v1/me') {
        await ensureIsolation(env).catch(() => {});
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar data terisolasi per user');
      }
      if ((path === '/v1/media' || path === '/v1/media/upload') && method === 'POST' && (request.headers.get('content-type') || '').includes('multipart/form-data')) {
        try { const form=await request.formData(); const file=form.get('file'); if(!file||typeof file.arrayBuffer!=='function') return fail(400,'media_file_required','Field file wajib diisi'); const plan=await planForUser(env,apiUserId); return json({data:await uploadMedia(env,{userId:apiUserId,workspaceId:form.get('workspace_id')||null,workspaceIds:await accessibleWsIds(env,apiUserId),file,filename:file.name,contentType:file.type,altText:form.get('alt_text')||null,width:form.get('width')||undefined,height:form.get('height')||undefined,plan:plan.plan})},201); }
        catch(err){return failErr(err,'media_upload_failed');}
      }
      const tiktokUploadMatch = path.match(/^\/v1\/accounts\/([^/]+)\/tiktok\/upload-video$/);
      if (tiktokUploadMatch && method === 'POST' && (request.headers.get('content-type') || '').includes('multipart/form-data')) {
        try {
          const destination = await ownedDestination(env, apiUserId, decodeURIComponent(tiktokUploadMatch[1]));
          if (!destination || destination.platform !== 'tiktok') return fail(404, 'not_found', 'Akun TikTok tidak ditemukan');
          const form = await request.formData(); const file = form.get('file');
          if (!file || typeof file.arrayBuffer !== 'function') return fail(400, 'media_file_required', 'Field file wajib diisi');
          if (file.size > 64 * 1024 * 1024) return fail(413, 'media_too_large', 'Upload langsung lewat BeresKonten dibatasi 64 MB agar aman di Worker; gunakan URL publik terverifikasi untuk file lebih besar.');
          if (form.get('music_usage_confirmed') !== 'true') return fail(422, 'music_confirmation_required', 'Konfirmasi Music Usage Confirmation TikTok wajib dipilih pemilik akun.');
          const mode = form.get('post_mode') === 'MEDIA_UPLOAD' ? 'MEDIA_UPLOAD' : 'DIRECT_POST';
          const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: apiUserId, destination });
          if (!token) return fail(401, 'needs_reauth', 'TikTok belum terhubung atau token kedaluwarsa');
          let postInfo = null;
          if (mode === 'DIRECT_POST') {
            const creator = await tiktokCreatorInfo(token);
            const privacy = String(form.get('privacy_level') || '');
            if (!privacy || !creator.privacy_level_options.includes(privacy)) return fail(422, 'privacy_required', 'Pilih privasi TikTok dari creator-info; tidak ada pilihan bawaan.');
            const brandContent = form.get('brand_content_toggle') === 'true';
            const brandOrganic = form.get('brand_organic_toggle') === 'true';
            if ((brandContent || brandOrganic) && privacy === 'SELF_ONLY') return fail(422, 'commercial_private_not_allowed', 'Konten komersial TikTok tidak boleh privat SELF_ONLY.');
            const title = String(form.get('title') || form.get('caption') || '');
            if (title.length > 2200) return fail(422, 'caption_too_long', 'Caption video TikTok maksimal 2200 karakter.');
            postInfo = { title, privacy_level: privacy,
              disable_comment: creator.comment_disabled || form.get('disable_comment') === 'true',
              disable_duet: creator.duet_disabled || form.get('disable_duet') === 'true',
              disable_stitch: creator.stitch_disabled || form.get('disable_stitch') === 'true',
              brand_content_toggle: brandContent, brand_organic_toggle: brandOrganic,
              is_aigc: form.get('is_aigc') === 'true',
              video_cover_timestamp_ms: Math.max(0, Math.min(3600000, Number(form.get('video_cover_timestamp_ms')) || 0)) };
          }
          const bytes = new Uint8Array(await file.arrayBuffer());
          return json({ data: await uploadTikTokVideoFile(token, bytes, { contentType: file.type, postInfo, mode }) }, 201);
        } catch (err) { return fail(err.status || 502, err.code || 'tiktok_upload_failed', err.message); }
      }
      const body = method === 'GET' || method === 'DELETE' ? {} : (path === '/v1/posts/import-csv' && (request.headers.get('content-type') || '').includes('csv') ? { csv: await request.text() } : await request.json().catch(() => ({})));

      const operation = matchAnalytics(method,path);
      if (operation) {
        try {
          const spaces = await accessibleWorkspaces(env,{ id:apiUserId });
          const provider = analyticsProviders(env,apiUserId,{
            threadsConnection, connectionToken, instagramContext, facebookContext, youtubeContext,
            thGet, igGet, ytGet, graphGetFallback, graphGet, linkedinInsights, pinterestInsights, linkedinAudience, pinterestAudience,
            xInsights, telegramInsights, discordInsights,
          });
          return json(await analyticsRequest({
            db:env.DB, user:apiUserId, spaces, provider, op:operation, path, query:url.searchParams, body,
          }));
        } catch (error) {
          if (error.status && error.code && error.name === 'AnalyticsError') return failErr(error);
          return fail(503,'analytics_unavailable','Data belum dapat dibaca. Coba lagi nanti.');
        }
      }

      // Invoice tidak dibuat bila QR merchant resmi belum terpasang:
      // invoice pending tanpa cara bayar hanya mengunci kode unik.
      if (method === 'POST' && (path === '/v1/billing/qris-invoices' || path === '/v1/billing/invoices')
          && !merchantConfig(env)) {
        return fail(503, 'merchant_qr_unavailable', 'QR merchant resmi belum tersedia, invoice tidak dibuat. Jangan bayar ke QR dari sumber lain.');
      }
      if (isQrisBillingPath(path)) {
        return handleQrisBillingRequest(env, { userId: apiUserId, method, path, body, query: Object.fromEntries(url.searchParams) });
      }
      if (isBillingVoucherPath(path)) {
        return handleBillingVoucherRequest(env, { userId: apiUserId, method, path, body, query: Object.fromEntries(url.searchParams) });
      }
      const isVoucherAdminRoute = path === '/v1/billing/vouchers' || /^\/v1\/billing\/vouchers\/[^/]+$/.test(path);
      if ((isVoucherAdminRoute || path === '/v1/errors' || path === '/v1/errors/summary')
          && !(await isSuperUserId(env, apiUserId))) {
        return fail(403, 'super_admin_required', 'Khusus super admin BeresKonten');
      }
      if (path === '/v1/billing/vouchers' && method === 'GET') {
        try { return json({ data: await listVouchers(env, { limit: url.searchParams.get('limit') }) }); }
        catch (err) { return fail(err.status || 400, err.code || 'voucher_list_failed', err.message); }
      }
      if (path === '/v1/billing/vouchers' && method === 'POST') {
        try { return json({ data: await createVoucher(env, body) }, 201); }
        catch (err) { return fail(err.status || 400, err.code || 'voucher_create_failed', err.message); }
      }
      const voucherMatch = path.match(/^\/v1\/billing\/vouchers\/([^/]+)$/);
      if (voucherMatch && method === 'DELETE') {
        try { return json({ data: await deactivateVoucher(env, decodeURIComponent(voucherMatch[1])) }); }
        catch (err) { return fail(err.status || 400, err.code || 'voucher_deactivate_failed', err.message); }
      }
      if (path === '/v1/me' && method === 'GET') {
        const profile = apiUserId ? await getProfile(env, apiUserId).catch(() => null) : null;
        return json({ name: 'BeresKonten', timezone: profile?.timezone || 'Asia/Jakarta', mode: profile?.mode || 'creator', profile, platforms: PLATFORMS });
      }
      if (path === '/v1/profile' && method === 'GET') return json({ data: await getProfile(env, apiUserId) });
      if (path === '/v1/profile' && (method === 'PATCH' || method === 'PUT' || method === 'POST')) {
        try { return json({ data: await updateProfile(env, apiUserId, body) }); }
        catch (err) { return fail(err.status || 400, err.code || 'profile_failed', err.message); }
      }
      const postingTimesMatch = path.match(/^\/v1\/workspaces\/([^/]+)\/posting-times(?:\/([^/]+))?$/);
      if (postingTimesMatch) {
        const wsId = decodeURIComponent(postingTimesMatch[1]);
        try {
          if (method === 'GET') return json(await listPostingTimes(env, apiUserId, wsId));
          if (method === 'PUT') {
            if (body.timezone) await updateWorkspaceTimezone(env, apiUserId, wsId, body.timezone);
            return json(await replacePostingTimes(env, apiUserId, wsId, body.times || body.posting_times || []));
          }
          if (method === 'POST') return json(await addPostingTime(env, apiUserId, wsId, { label: body.label || '', time: body.time }), 201);
          if (method === 'DELETE' && postingTimesMatch[2]) return json(await deletePostingTime(env, apiUserId, wsId, decodeURIComponent(postingTimesMatch[2])));
        } catch (err) { return fail(err.status || 400, err.code || 'posting_times_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk posting-times');
      }
      const queueMatch = path.match(/^\/v1\/workspaces\/([^/]+)\/queue\/next$/);
      if (queueMatch && method === 'GET') {
        try { return json({ data: await nextQueueSlot(env, apiUserId, decodeURIComponent(queueMatch[1])) }); }
        catch (err) { return fail(err.status || 400, err.code || 'queue_failed', err.message); }
      }

      if (path === '/v1/accounts' && method === 'GET') {
        return json(await listAccounts(env, apiUserId, {
          platform: url.searchParams.get('platform') || undefined,
          page: url.searchParams.get('page') || undefined,
          limit: url.searchParams.get('limit') || undefined,
          search: url.searchParams.get('search') || undefined,
          status: url.searchParams.get('status') || undefined,
        }));
      }

      if (path === '/v1/accounts/sync-threads' && method === 'POST') {
        try { return json({ data: await syncThreadsDestination(env, { ownerUserId: apiUserId }) }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path === '/v1/accounts/sync-meta' && method === 'POST') {
        try { return json({ data: await syncMetaDestinations(env, { ownerUserId: apiUserId }) }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      const delKey = path.match(/^\/v1\/api-keys\/by-name\/(.+)$/);
      if (delKey && method === 'DELETE') {
        const del = await env.DB.prepare('DELETE FROM api_keys WHERE name = ? AND user_id = ?').bind(decodeURIComponent(delKey[1]), apiUserId).run();
        return json({ ok: true, deleted: del.meta?.changes || 0 });
      }


      if (path === '/v1/api-keys' && method === 'GET') { await ensureBackendHardeningSchema(env); const {results}=await env.DB.prepare('SELECT id,name,scopes,expires_at,last_used_at,revoked_at,created_at FROM api_keys WHERE user_id=? ORDER BY created_at DESC LIMIT 100').bind(apiUserId).all(); return json({data:results.map(x=>({...x,name:safeKeyName(x.name),scopes:effectiveScopes(x)}))}); }
      if (path === '/v1/api-keys' && method === 'POST') { try { await ensureBackendHardeningSchema(env); const scopes=validateScopes(body.scopes||['read','write']); if (scopes.includes('admin') && !(await isSuperUserId(env, apiUserId))) return fail(403,'admin_scope_forbidden','Scope admin hanya untuk super admin BeresKonten'); if(body.expires_at&&(Number.isNaN(Date.parse(body.expires_at))||Date.parse(body.expires_at)<=Date.now())) return fail(400,'invalid_expires_at','expires_at harus tanggal ISO di masa depan'); const key='bk_'+[...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,'0')).join(''); const id=crypto.randomUUID(); const inserted=await env.DB.prepare('INSERT INTO api_keys (id,name,key_hash,user_id,scopes,expires_at,created_at) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM api_keys WHERE user_id=? AND revoked_at IS NULL)<20').bind(id,safeKeyName(body.name),await sha256(key),apiUserId,serializeScopes(scopes),body.expires_at||null,now(),apiUserId).run(); if(!inserted.meta?.changes) return fail(409,'api_key_limit_reached','Maksimal 20 API key aktif'); return json({data:{id,name:safeKeyName(body.name),scopes,expires_at:body.expires_at||null,api_key:key}},201); } catch(err){return fail(err.status===400?400:500,'api_key_create_failed','Periksa izin dan masa berlaku. Periksa daftar sebelum mencoba lagi.');} }
      const apiKeyMatch=path.match(/^\/v1\/api-keys\/([^/]+)$/); if(apiKeyMatch&&method==='DELETE'){const ok=await revokeApiKey(env,apiUserId,decodeURIComponent(apiKeyMatch[1]));return ok?json({ok:true,revoked:true}):fail(404,'not_found','API key tidak ditemukan');}
      if (path === '/v1/errors' && method === 'GET') return json({data:await listErrorLogs(env,{userId:apiUserId,limit:Number(url.searchParams.get('limit'))||50})});
      if (path === '/v1/errors/summary' && method === 'GET') return json({data:await errorSummary(env,{sinceHours:Number(url.searchParams.get('since_hours'))||24,topLimit:Number(url.searchParams.get('top_limit'))||10})});
      if (path === '/v1/accounts/sync-youtube' && method === 'POST') {
        try { return json({ data: await syncYoutubeDestination(env, { ownerUserId: apiUserId }) }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }

      if (path === '/v1/accounts/sync-linkedin' && method === 'POST') {
        try { const out = await syncLinkedinDestinations(env, upsertDestination, { ownerUserId: apiUserId }); return json({ data: out.destinations, organization_note: out.organization_note }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path.startsWith('/v1/linkedin/')) {
        try {
          const destId = url.searchParams.get('destination_id') || body.destination_id;
          let destination = null;
          try { destination = await destinationByPlatform(env, 'linkedin', destId, apiUserId); } catch (e) { if (destId || path !== '/v1/linkedin/profile') throw e; }
          if (destination && apiUserId && destination.user_id && destination.user_id !== apiUserId) return fail(403, 'forbidden', 'Destination LinkedIn ini milik user lain');
          if (path === '/v1/linkedin/profile' && method === 'GET') {
            const token = await linkedinToken(env, destination?.connection_id, apiUserId);
            return json({ destination_id: destination?.id || null, platform: 'linkedin', profile: await linkedinProfile(env, token) });
          }
          if (path === '/v1/linkedin/posts' && method === 'GET') return json({ data: await linkedinPosts(env, destination, Math.min(Number(url.searchParams.get('limit')) || 25, 100), apiUserId) });
          const liPostMatch = path.match(/^\/v1\/linkedin\/posts\/(.+)$/);
          if (liPostMatch && method === 'GET') return json({ data: await linkedinPostById(env, destination, decodeURIComponent(liPostMatch[1]), apiUserId) });
          if (path === '/v1/linkedin/insights' && method === 'GET') return json(await linkedinInsights(env, destination, url.searchParams.get('post_id'), apiUserId));
          if (path === '/v1/linkedin/publishing-limit' && method === 'GET') return json({ data: await linkedinPublishingLimit(env, destination, apiUserId) });
          if (path === '/v1/linkedin/audience' && method === 'GET') return json({ data: await linkedinAudience(env, destination, apiUserId) });
          if (path === '/v1/linkedin/comments' && method === 'GET') return json(await linkedinOrganizationComments(env, destination, url.searchParams.get('post_id'), { limit: url.searchParams.get('limit'), ownerUserId: apiUserId }));
          if (path === '/v1/linkedin/comments' && method === 'POST') return json({ data: await linkedinOrganizationComment(env, destination, { postId: body.post_id || body.platform_post_id, text: body.text, parentCommentId: body.parent_comment_id || body.comment_id || null, ownerUserId: apiUserId }) }, 201);
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk ' + path);
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }

      if (path === '/v1/accounts/sync-pinterest' && method === 'POST') {
        try { const out = await syncPinterestDestinations(env, upsertDestination, { ownerUserId: apiUserId }); return json({ data: out.destinations, board_note: out.board_note }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path === '/v1/pinterest/affiliate-pins' && method === 'POST') {
        let pin;
        try { pin = buildPinterestAffiliatePin(body); } catch (e) { return fail(e.status || 400, e.code || 'invalid_affiliate_pin', e.message); }
        const destination = await ownedDestination(env, apiUserId, pin.destination_id);
        if (!destination || destination.platform !== 'pinterest') return fail(400, 'invalid_destination', 'destination_id wajib board Pinterest milik user/workspace ini');
        if (!destination.chat_id || String(destination.chat_id).startsWith('account:')) return fail(400, 'pinterest_board_required', 'Destination Pinterest ini belum punya board; buat board lalu sinkronkan ulang');
        await ensurePinterestPostColumns(env); await ensurePostSchema(env);
        try { await reservePostQuota(env, apiUserId, 1); }
        catch (e) { return fail(e.status || 403, e.code || 'quota_exceeded', e.message); }
        const id = crypto.randomUUID();
        try {
          await env.DB.prepare('INSERT INTO posts (id, text, title, media_url, link_url, alt_text, destination_ids, caption_variants, status, user_id, workspace_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(id, pin.description, pin.title, pin.media_url, pin.link_url, pin.alt_text, JSON.stringify([destination.id]), '{}', 'draft', apiUserId, destination.workspace_id || null, now(), now()).run();
        } catch (e) { await releasePostQuota(env, apiUserId, 1); throw e; }
        let post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
        if (pin.queue) {
          const slot = await nextQueueSlot(env, apiUserId, body.workspace_id || destination.workspace_id || 'main');
          post = await schedulePost(env, post, slot.scheduled_at);
        } else if (pin.scheduled_at) post = await schedulePost(env, post, pin.scheduled_at);
        return json({ ...publicPost(post), affiliate: pin.affiliate, pinterest_trial_note: 'Draf/jadwal tersimpan. App Pinterest Trial masih pending; connect dan posting live belum terverifikasi, dan Pin Trial bersifat sandbox/terlihat pemilik setelah disetujui.' }, pin.scheduled_at || pin.queue ? 202 : 201);
      }
      if (path.startsWith('/v1/pinterest/')) {
        try {
          const destId = url.searchParams.get('destination_id') || body.destination_id;
          let destination = null;
          try { destination = await destinationByPlatform(env, 'pinterest', destId, apiUserId); } catch (e) { if (destId || path !== '/v1/pinterest/profile') throw e; }
          if (destination && apiUserId && destination.user_id && destination.user_id !== apiUserId) return fail(403, 'forbidden', 'Destination Pinterest ini milik user lain');
          if (path === '/v1/pinterest/profile' && method === 'GET') {
            const token = await pinterestToken(env, destination?.connection_id, apiUserId);
            return json({ destination_id: destination?.id || null, platform: 'pinterest', profile: await pinterestProfile(env, token) });
          }
          if (path === '/v1/pinterest/boards' && method === 'GET') {
            const token = await pinterestToken(env, destination?.connection_id, apiUserId);
            const boards = await pinterestBoards(env, token, Math.min(Number(url.searchParams.get('limit')) || 100, 100));
            return json({ data: boards.map(normalizePinterestBoard),
              boards_write: (await pinterestPublishingLimit(env, destination, apiUserId)).boards_write });
          }
          if (path === '/v1/pinterest/boards' && method === 'POST') {
            return json({ data: await pinterestCreateBoard(env, destination, body, apiUserId) }, 201);
          }
          if (path === '/v1/pinterest/pins' && method === 'GET') return json({ data: await pinterestPins(env, destination, Math.min(Number(url.searchParams.get('limit')) || 25, 100), apiUserId) });
          const pinMatch = path.match(/^\/v1\/pinterest\/pins\/(.+)$/);
          if (pinMatch && method === 'GET') return json({ data: await pinterestPinById(env, destination, decodeURIComponent(pinMatch[1]), apiUserId) });
          if (path === '/v1/pinterest/insights' && method === 'GET') return json(await pinterestInsights(env, destination, { pin_id: url.searchParams.get('pin_id'), start_date: url.searchParams.get('start_date'), end_date: url.searchParams.get('end_date'), metric_types: url.searchParams.get('metric_types'), ownerUserId: apiUserId }));
          if (path === '/v1/pinterest/publishing-limit' && method === 'GET') return json({ data: await pinterestPublishingLimit(env, destination, apiUserId) });
          if (path === '/v1/pinterest/audience' && method === 'GET') return json({ data: await pinterestAudience(env, destination, { start_date: url.searchParams.get('start_date'), end_date: url.searchParams.get('end_date'), ownerUserId: apiUserId }) });
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk ' + path);
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }

      if (path === '/v1/accounts/sync-x' && method === 'POST') {
        try { const out = await syncXDestination(env, upsertDestination, { ownerUserId: apiUserId }); return json({ data: out.destinations, profile: out.profile }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path === '/v1/accounts/sync-discord' && method === 'POST') {
        try { const out = await syncDiscordDestinations(env, upsertDestination, { ownerUserId: apiUserId, guildIdHint: body.guild_id || null }); return json({ data: out.destinations, notes: out.notes }); }
        catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path === '/v1/accounts/sync-telegram' && method === 'POST') {
        try {
          const destination = await destinationByPlatform(env, 'telegram', body.destination_id, apiUserId);
          const status = await telegramChatStatus(env, destination, apiUserId);
          const saved = await upsertDestination(env, {
            platform: 'telegram', name: status.chat.title || destination.name,
            chat_id: status.chat.id, username: status.chat.username,
            metadata: { kind: status.chat.type, title: status.chat.title, description: status.chat.description,
              bot_id: status.bot.id, bot_username: status.bot.username, bot_status: status.bot_member_status,
              can_post_messages: status.can_post_messages, member_count: status.member_count, connect_mode: status.connect_mode },
          }, { ownerUserId: apiUserId, workspaceId: destination.workspace_id, connectionId: destination.connection_id });
          return json({ data: [saved], status });
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path.startsWith('/v1/x/')) {
        try {
          const destId = url.searchParams.get('destination_id') || body.destination_id;
          let destination = null;
          try { destination = await destinationByPlatform(env, 'x', destId, apiUserId); }
          catch (e) { if (destId || !['/v1/x/status', '/v1/x/quota', '/v1/x/cost-estimate'].includes(path)) throw e; }
          if (path === '/v1/x/status' && method === 'GET') return json({ platform: 'x', configured: xConfigured(env), destination_id: destination?.id || null, note: xConfigured(env) ? 'X terkonfigurasi; posting berbayar pay-per-use dari kredit app pemilik.' : 'X belum dikonfigurasi: X_CLIENT_ID belum dipasang di Worker.' });
          if (path === '/v1/x/quota' && method === 'GET') return json(await xQuota(env, destination, apiUserId));
          if (path === '/v1/x/cost-estimate' && method === 'POST') return json(xCostEstimate({ text: body.text || body.content || '', threadParts: body.thread_parts || [], replyToId: body.reply_to_id || null }));
          if (path === '/v1/x/profile' && method === 'GET') {
            const token = await xToken(env, destination?.connection_id, apiUserId);
            return json({ destination_id: destination?.id || null, platform: 'x', profile: await xProfile(env, token) });
          }
          if (path === '/v1/x/posts' && method === 'GET') return json(await xPosts(env, destination, { limit: Number(url.searchParams.get('limit')) || 25, paginationToken: url.searchParams.get('pagination_token') }, apiUserId));
          if (path === '/v1/x/mentions' && method === 'GET') return json({ data: await xMentions(env, destination, { limit: Number(url.searchParams.get('limit')) || 25 }, apiUserId) });
          if (path === '/v1/x/insights' && method === 'GET') return json(await xInsights(env, destination, { postId: url.searchParams.get('post_id'), limit: Number(url.searchParams.get('limit')) || 10 }, apiUserId));
          if (path === '/v1/x/reply' && method === 'POST') {
            if (!body.reply_to_id || !body.text) return fail(400, 'invalid', 'reply_to_id dan text wajib diisi');
            return json({ ok: true, platform: 'x', ...(await xReply(env, destination, { text: body.text, replyToId: body.reply_to_id }, apiUserId)) });
          }
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk ' + path);
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path.startsWith('/v1/telegram/')) {
        try {
          const destId = url.searchParams.get('destination_id') || body.destination_id;
          let destination = null;
          try { destination = await destinationByPlatform(env, 'telegram', destId, apiUserId); }
          catch (e) { if (destId || path !== '/v1/telegram/status') throw e; }
          if (path === '/v1/telegram/status' && method === 'GET') {
            return json(destination ? await telegramChatStatus(env, destination, apiUserId) : telegramStatus(env));
          }
          if (path === '/v1/telegram/history' && method === 'GET') return json(await telegramHistory(env, destination, apiUserId, { limit: Number(url.searchParams.get('limit')) || 25 }));
          if (path === '/v1/telegram/insights' && method === 'GET') return json(await telegramInsights(env, destination, apiUserId));
          if (path === '/v1/telegram/reply' && method === 'POST') {
            if (!body.reply_to_id || !body.text) return fail(400, 'invalid', 'reply_to_id (message_id) dan text wajib diisi');
            return json({ ok: true, platform: 'telegram', ...(await telegramReply(env, destination, { text: body.text, replyToId: body.reply_to_id }, apiUserId)) });
          }
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk ' + path);
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path.startsWith('/v1/discord/')) {
        try {
          const destId = url.searchParams.get('destination_id') || body.destination_id;
          let destination = null;
          try { destination = await destinationByPlatform(env, 'discord', destId, apiUserId); }
          catch (e) { if (destId || !['/v1/discord/status', '/v1/discord/guilds'].includes(path)) throw e; }
          if (path === '/v1/discord/status' && method === 'GET') return json({ platform: 'discord', configured: discordConfigured(env), destination_id: destination?.id || null, note: discordConfigured(env) ? 'Discord terkonfigurasi; bot diundang lewat OAuth dengan permission least-privilege.' : 'Discord belum dikonfigurasi: DISCORD_CLIENT_ID/DISCORD_CLIENT_SECRET/DISCORD_BOT_TOKEN belum lengkap di Worker.' });
          if (path === '/v1/discord/profile' && method === 'GET') {
            const token = await discordUserToken(env, destination?.connection_id, apiUserId);
            return json({ destination_id: destination?.id || null, platform: 'discord', profile: await discordUserProfile(env, token) });
          }
          if (path === '/v1/discord/guilds' && method === 'GET') {
            const token = await discordUserToken(env, destination?.connection_id, apiUserId);
            const [mine, bots] = await Promise.all([discordUserGuilds(env, token), discordBotGuilds(env)]);
            const botSet = new Set(bots.map((g) => String(g.id)));
            return json({ data: mine.map((g) => ({ id: g.id, name: g.name, icon: g.icon || null, owner: Boolean(g.owner), permissions: g.permissions, bot_present: botSet.has(String(g.id)) })) });
          }
          if (path === '/v1/discord/channels' && method === 'GET') {
            const { results } = await env.DB.prepare("SELECT * FROM destinations WHERE platform = 'discord' AND user_id = ? ORDER BY name LIMIT 100").bind(apiUserId).all().catch(() => ({ results: [] }));
            return json({ data: (results || []).map(publicDestination) });
          }
          if (path === '/v1/discord/posts' && method === 'GET') return json({ data: await discordMessages(env, destination, { limit: Number(url.searchParams.get('limit')) || 25, before: url.searchParams.get('before') }, apiUserId) });
          if (path === '/v1/discord/insights' && method === 'GET') return json(await discordInsights(env, destination, apiUserId));
          if (path === '/v1/discord/reply' && method === 'POST') {
            if (!body.reply_to_id || !body.text) return fail(400, 'invalid', 'reply_to_id (message_id) dan text wajib diisi');
            return json({ ok: true, platform: 'discord', ...(await discordReply(env, destination, { text: body.text, replyToId: body.reply_to_id }, apiUserId)) });
          }
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk ' + path);
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path.startsWith('/v1/youtube/')) {
        try {
          const { token } = await youtubeContext(env, url.searchParams.get('destination_id') || body.destination_id || null, apiUserId);
          const limit = Math.min(Number(url.searchParams.get('limit')) || 25, 50);
          if (path === '/v1/youtube/channel' && method === 'GET') {
            const d = await ytGet('channels?part=snippet,statistics,contentDetails,status&mine=true', token);
            return json({ platform: 'youtube', channel: (d.items || [])[0] || null });
          }
          if (path === '/v1/youtube/videos' && method === 'GET') {
            const destId = url.searchParams.get('destination_id') || body.destination_id || null;
            if (destId) {
              const dest = await ownedDestination(env, apiUserId, destId);
              if (!dest || dest.platform !== 'youtube') return fail(404, 'not_found', 'Akun YouTube tidak ditemukan');
              const page = await wavePlatformPage(env, apiUserId, dest,
                { cursor: url.searchParams.get('cursor'), limit });
              return json({ data: page.data, next_cursor: page.has_more ? page.cursor : null, source: page.source });
            }
            const ch = (await ytGet('channels?part=contentDetails&mine=true', token)).items?.[0];
            const uploads = ch?.contentDetails?.relatedPlaylists?.uploads;
            if (!uploads) return json({ data: [] });
            const pageToken = url.searchParams.get('cursor');
            const pl = await ytGet(`playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploads)}&maxResults=${limit}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`, token);
            const ids = (pl.items || []).map(i => i.contentDetails?.videoId).filter(Boolean);
            const videos = ids.length
              ? (await ytGet(`videos?part=snippet,statistics,contentDetails,status&id=${ids.map(encodeURIComponent).join(',')}`, token)).items || [] : [];
            const byId = new Map(videos.map(v => [v.id, v]));
            return json({ data: ids.map(id => { const v = byId.get(id) || {}; return {
              video_id: id, title: v.snippet?.title || null, description: v.snippet?.description || null,
              published_at: v.snippet?.publishedAt || null,
              thumbnail_url: v.snippet?.thumbnails?.medium?.url || null,
              duration: v.contentDetails?.duration || null,
              privacy_status: v.status?.privacyStatus || null,
              statistics: v.statistics || null,
              share_url: 'https://www.youtube.com/watch?v=' + id }; }),
              next_cursor: pl.nextPageToken || null });
          }
          if (path === '/v1/youtube/video-status' && method === 'GET') {
            const vid = url.searchParams.get('video_id'); if (!vid) return fail(400, 'invalid', 'video_id wajib diisi');
            const d = await ytGet(`videos?part=snippet,status,statistics,processingDetails&id=${encodeURIComponent(vid)}`, token);
            return json({ platform: 'youtube', video: (d.items || [])[0] || null });
          }
          if (path === '/v1/youtube/insights' && method === 'GET') {
            const end = url.searchParams.get('end_date') || new Date().toISOString().slice(0, 10);
            const start = url.searchParams.get('start_date') || new Date(Date.now() - 27 * 86400000).toISOString().slice(0, 10);
            const metrics = url.searchParams.get('metrics') || 'views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments,shares';
            const q = new URLSearchParams({ ids: 'channel==MINE', startDate: start, endDate: end, metrics, dimensions: url.searchParams.get('dimensions') || 'day', sort: 'day' });
            const res = await fetch('https://youtubeanalytics.googleapis.com/v2/reports?' + q, { headers: { authorization: 'Bearer ' + token } });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || d.error) throw platformError(d.error?.message || ('YouTube Analytics HTTP ' + res.status + ' (butuh YouTube Analytics API aktif dan scope yt-analytics.readonly)'), res.status);
            return json({ platform: 'youtube', start_date: start, end_date: end, column_headers: d.columnHeaders || [], rows: d.rows || [] });
          }
          if (path === '/v1/youtube/comments' && method === 'GET') {
            const vid = url.searchParams.get('video_id');
            const q = vid ? `commentThreads?part=snippet,replies&videoId=${encodeURIComponent(vid)}&maxResults=${limit}&order=time` : `commentThreads?part=snippet,replies&allThreadsRelatedToChannelId=${encodeURIComponent((await ytGet('channels?part=id&mine=true', token)).items?.[0]?.id || '')}&maxResults=${limit}&order=time`;
            const d = await ytGet(q, token);
            return json({ data: (d.items || []).map(i => ({ id: i.id, video_id: i.snippet?.videoId, top_comment: i.snippet?.topLevelComment?.snippet || null, reply_count: i.snippet?.totalReplyCount || 0, replies: (i.replies?.comments || []).map(c => ({ id: c.id, ...c.snippet })) })) });
          }
          if (path === '/v1/youtube/reply' && method === 'POST') {
            if (!body.comment_id || !body.text) return fail(400, 'invalid', 'comment_id (ID komentar induk) dan text wajib diisi');
            const res = await fetch('https://www.googleapis.com/youtube/v3/comments?part=snippet', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ snippet: { parentId: body.comment_id, textOriginal: body.text } }) });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.id) throw platformError(d.error?.message || ('Balas komentar YouTube gagal HTTP ' + res.status + ' (butuh scope youtube.force-ssl)'), res.status);
            return json({ ok: true, id: d.id, platform: 'youtube' });
          }
          if (path === '/v1/youtube/quota' && method === 'GET') {
            const destId = url.searchParams.get('destination_id') || body.destination_id || null;
            return json(youtubeQuotaInfo(destId ? await localTodayUtc(env, destId) : null));
          }
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      const socialErr = (err) => fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message);
      if (path.startsWith('/v1/threads/')) {
        try {
          const { destination, userId, token } = await threadsContext(env, url.searchParams.get('destination_id') || body.destination_id, apiUserId, permissionForRoute(method,path));
          const limit = Math.min(Number(url.searchParams.get('limit')) || 25, 100);
          if (path === '/v1/threads/profile' && method === 'GET') return json({ destination_id: destination?.id || null, platform: 'threads', profile: await thGet('me?fields=id,username,name,threads_profile_picture_url,threads_biography', token) });
          if (path === '/v1/threads/posts' && method === 'GET') {
            const after = url.searchParams.get('cursor');
            const raw = await thGet(`${graphId(userId)}/threads?fields=${WAVE_FIELDS.threads}&limit=${limit}${after ? '&after=' + encodeURIComponent(after) : ''}`, token);
            return json({ data: raw.data || [], next_cursor: raw.paging?.next ? raw.paging?.cursors?.after || null : null });
          }
          if (path === '/v1/threads/insights' && method === 'GET') {
            const metric = url.searchParams.get('metric') || 'views,likes,replies,reposts,quotes,followers_count';
            return json({ destination_id: destination?.id || null, platform: 'threads', data: (await thGet(`${graphId(userId)}/threads_insights?metric=${encodeURIComponent(metric)}`, token)).data || [] });
          }
          if (path === '/v1/threads/quota' && method === 'GET') return json({ destination_id: destination?.id || null, platform: 'threads', data: (await thGet(`${graphId(userId)}/threads_publishing_limit?fields=quota_usage,config`, token)).data || [] });
          if (path === '/v1/threads/mentions' && method === 'GET') {
            const after = url.searchParams.get('cursor');
            const raw = await thGet(`${graphId(userId)}/mentions?fields=${WAVE_FIELDS.threads}&limit=${limit}${after ? '&after=' + encodeURIComponent(after) : ''}`, token);
            return json({ data: raw.data || [], next_cursor: raw.paging?.next ? raw.paging?.cursors?.after || null : null,
              note: 'Status open/ignored/replied lokal tersedia di GET /v1/mentions.' });
          }
          if (path === '/v1/threads/replies' && method === 'GET') {
            const postId = url.searchParams.get('post_id'); if (!postId) return fail(400, 'invalid', 'post_id wajib diisi');
            const kind = url.searchParams.get('conversation') ? 'conversation' : 'replies';
            const after = url.searchParams.get('cursor');
            const raw = await thGet(`${graphId(postId)}/${kind}?fields=${WAVE_FIELDS.threads}&limit=${limit}${after ? '&after=' + encodeURIComponent(after) : ''}`, token);
            let data = raw.data || [];
            const q = (url.searchParams.get('q') || '').trim().toLowerCase();
            if (q) data = data.filter(r => String(r.text || '').toLowerCase().includes(q)
              || String(r.username || '').toLowerCase().includes(q));
            return json({ data, next_cursor: raw.paging?.next ? raw.paging?.cursors?.after || null : null,
              ...(q ? { filtered_locally: true, note: 'Threads API tidak membuka pencarian balasan; q menyaring halaman balasan resmi ini.' } : {}) });
          }
          if (path === '/v1/threads/reply' && method === 'POST') {
            if (!body.post_id || !body.text) return fail(400, 'invalid', 'post_id dan text wajib diisi');
            const replyMedia = Array.isArray(body.media_items) && body.media_items.length
              ? body.media_items : body.media_url ? [{ url: body.media_url, type: body.media_type }] : [];
            for (const item of replyMedia) {
              try { validatePublicHttpsUrl(item.url, 'media_url'); } catch (e) { return fail(400, e.code, e.message); }
            }
            let replyPlan;
            try {
              replyPlan = threadsPlan(replyMedia, body.text, {
                ...(body.poll_options ? { poll_options: body.poll_options } : {}),
                ...(body.link_url ? { link_url: body.link_url } : {}),
                ...(body.reply_control ? { reply_control: body.reply_control } : {}),
                ...(body.topic_tag ? { topic_tag: body.topic_tag } : {}),
              }, body.post_id);
            } catch (e) { return fail(e.status || 422, e.code || 'unsupported_post_content', e.message); }
            const replyChildren = [];
            for (const childPayload of replyPlan.childPayloads) {
              const child = await graphCall(`https://graph.threads.net/v1.0/${graphId(userId)}/threads`, token, childPayload);
              replyChildren.push(String(child.id));
            }
            const c = await graphCall(`https://graph.threads.net/v1.0/${graphId(userId)}/threads`, token,
              { ...replyPlan.parentPayload, ...(replyChildren.length ? { children: replyChildren } : {}) });
            await new Promise(r => setTimeout(r, 30000));
            for (let i = 0; i < 12; i++) { const st = await graphGet(`https://graph.threads.net/v1.0/${graphId(c.id)}?fields=status,error_message`, token).catch(() => null); if (!st || st.status === 'FINISHED') break; if (st.status === 'ERROR' || st.status === 'EXPIRED') return fail(400, 'platform_error', 'Container Threads gagal: ' + (st.error_message || st.status)); await new Promise(r => setTimeout(r, 5000)); }
            const pub = await graphCall(`https://graph.threads.net/v1.0/${graphId(userId)}/threads_publish`, token, { creation_id: c.id });
            return json({ ok: true, id: String(pub.id), platform: 'threads' });
          }
          if (path === '/v1/threads/post-insights' && method === 'GET') {
            const postId = url.searchParams.get('post_id'); if (!postId) return fail(400, 'invalid', 'post_id wajib diisi');
            const metric = url.searchParams.get('metric') || 'views,likes,replies,reposts,quotes,shares';
            return json({ post_id: postId, platform: 'threads', data: (await thGet(`${graphId(postId)}/insights?metric=${encodeURIComponent(metric)}`, token)).data || [] });
          }
        } catch (err) { return socialErr(err); }
      }
      if (path.startsWith('/v1/instagram/')) {
        try {
          const { destination, igId, token } = await instagramContext(env, url.searchParams.get('destination_id') || body.destination_id, apiUserId, permissionForRoute(method,path));
          const limit = Math.min(Number(url.searchParams.get('limit')) || 25, 100);
          if (path === '/v1/instagram/profile' && method === 'GET') return json({ destination_id: destination.id, platform: 'instagram', profile: await igGet(`${graphId(igId)}?fields=id,username,name,profile_picture_url,biography,website,followers_count,follows_count,media_count`, token) });
          if (path === '/v1/instagram/media' && method === 'GET') {
            const after = url.searchParams.get('cursor');
            const raw = await igGet(`${graphId(igId)}/media?fields=${WAVE_FIELDS.instagram}&limit=${limit}${after ? '&after=' + encodeURIComponent(after) : ''}`, token);
            return json({ data: raw.data || [], next_cursor: raw.paging?.next ? raw.paging?.cursors?.after || null : null });
          }
          if (path === '/v1/instagram/stories' && method === 'GET') {
            const raw = await igGet(`${graphId(igId)}/stories?fields=id,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp,username&limit=${limit}`, token);
            return json({ destination_id: destination.id, platform: 'instagram', data: raw.data || [],
              note: 'Story aktif 24 jam; insight hanya tersedia selama story hidup dan dapat ditolak Meta bila penonton terlalu sedikit.' });
          }
          if (path === '/v1/instagram/story-insights' && method === 'GET') {
            const mediaId = url.searchParams.get('media_id'); if (!mediaId) return fail(400, 'invalid', 'media_id wajib diisi');
            const allowed = ['views', 'reach', 'replies', 'shares', 'navigation', 'follows', 'profile_visits', 'profile_activity', 'reposts', 'total_interactions'];
            const metrics = (url.searchParams.get('metric') || 'views,reach,replies,shares,total_interactions')
              .split(',').map(m => m.trim()).filter(Boolean);
            if (!metrics.length || metrics.some(m => !allowed.includes(m))) {
              return fail(400, 'invalid_metric', 'Metrik story: ' + allowed.join(', '));
            }
            const breakdown = metrics.includes('navigation') ? '&breakdown=story_navigation_action_type' : '';
            return json({ media_id: mediaId, platform: 'instagram',
              data: (await igGet(`${graphId(mediaId)}/insights?metric=${encodeURIComponent(metrics.join(','))}${breakdown}`, token)).data || [] });
          }
          if (path === '/v1/instagram/insights' && method === 'GET') {
            const metric = url.searchParams.get('metric') || 'reach,profile_views,accounts_engaged,total_interactions';
            const period = url.searchParams.get('period') || 'day';
            return json({ destination_id: destination.id, platform: 'instagram', data: (await igGet(`${graphId(igId)}/insights?metric=${encodeURIComponent(metric)}&period=${encodeURIComponent(period)}&metric_type=total_value`, token)).data || [] });
          }
          if (path === '/v1/instagram/quota' && method === 'GET') return json({ destination_id: destination.id, platform: 'instagram', data: (await igGet(`${graphId(igId)}/content_publishing_limit?fields=config,quota_usage`, token)).data || [] });
          if (path === '/v1/instagram/media-insights' && method === 'GET') {
            const mediaId = url.searchParams.get('media_id'); if (!mediaId) return fail(400, 'invalid', 'media_id wajib diisi');
            const metric = url.searchParams.get('metric') || 'reach,saved,likes,comments,shares,total_interactions';
            return json({ media_id: mediaId, platform: 'instagram', data: (await igGet(`${graphId(mediaId)}/insights?metric=${encodeURIComponent(metric)}`, token)).data || [] });
          }
          if (path === '/v1/instagram/comments' && method === 'GET') {
            const mediaId = url.searchParams.get('media_id');
            if (mediaId) return json({ data: (await igGet(`${graphId(mediaId)}/comments?fields=id,text,username,timestamp,like_count,replies{id,text,username,timestamp}&limit=${limit}`, token)).data || [] });
            const media = (await igGet(`${graphId(igId)}/media?fields=id,caption,permalink,timestamp,comments_count&limit=${Math.min(limit,25)}`, token)).data || [];
            const data = [];
            for (const m of media) { try { for (const c of (await igGet(`${graphId(m.id)}/comments?fields=id,text,username,timestamp,like_count&limit=50`, token)).data || []) data.push({ ...c, media_id: m.id, permalink: m.permalink || null, platform: 'instagram' }); } catch (e) { if (data.length) break; throw e; } }
            return json({ data });
          }
          if (path === '/v1/instagram/reply' && method === 'POST') {
            const commentId = body.comment_id || body.id; if (!commentId || !body.text) return fail(400, 'invalid', 'comment_id dan text wajib diisi');
            const r = await graphCall(`https://graph.facebook.com/v21.0/${graphId(commentId)}/replies`, token, { message: body.text });
            return json({ ok: true, id: r.id, platform: 'instagram' });
          }
        } catch (err) { return socialErr(err); }
      }
      if (path.startsWith('/v1/facebook/')) {
        try {
          const { destination, pageId, token, metaToken } = await facebookContext(env, url.searchParams.get('destination_id') || body.destination_id, apiUserId, permissionForRoute(method,path));
          const limit = Math.min(Number(url.searchParams.get('limit')) || 25, 100);
          const fb = (suffix) => graphGetFallback(`https://graph.facebook.com/v21.0/${graphId(pageId)}${suffix}`, token, metaToken);
          if (path === '/v1/facebook/profile' && method === 'GET') return json({ destination_id: destination.id, platform: 'facebook', profile: await fb('?fields=id,name,username,about,description,category,link,website,followers_count,fan_count,picture{url},cover{source},is_published,verification_status') });
          if (path === '/v1/facebook/posts' && method === 'GET') {
            const after = url.searchParams.get('cursor');
            const raw = await fb(`/published_posts?fields=${encodeURIComponent(WAVE_FIELDS.facebook)}&limit=${limit}${after ? '&after=' + encodeURIComponent(after) : ''}`);
            const known = await knownDeliveries(env, destination.id);
            return json({ data: (raw.data || []).map(r => normalizeWavePost('facebook', r, destination, known)),
              next_cursor: raw.paging?.next ? raw.paging?.cursors?.after || null : null });
          }
          if (path === '/v1/facebook/insights' && method === 'GET') {
            const allowed = ['page_media_view', 'page_total_media_view_unique', 'page_post_engagements', 'page_views_total', 'page_follows', 'page_follows_country', 'page_follows_city', 'page_video_views'];
            const metrics = (url.searchParams.get('metric') || 'page_media_view,page_post_engagements,page_views_total,page_follows')
              .split(',').map(m => m.trim()).filter(Boolean);
            if (!metrics.length || metrics.some(m => !allowed.includes(m))) {
              return fail(400, 'invalid_metric', 'Metrik Fanspage: ' + allowed.join(', '));
            }
            const period = metrics.some(m => m.endsWith('_country') || m.endsWith('_city')) ? 'lifetime' : 'day';
            return json({ destination_id: destination.id, platform: 'facebook',
              data: (await fb(`/insights?metric=${encodeURIComponent(metrics.join(','))}&period=${period}`)).data || [] });
          }
          if (path === '/v1/facebook/quota' && method === 'GET') {
            return json({ data: await wavePublishingLimit(env, apiUserId, destination) });
          }
          if (path === '/v1/facebook/comments' && method === 'GET') {
            const postId = url.searchParams.get('post_id');
            if (postId) {
              if (String(postId).includes('_') && !String(postId).startsWith(String(pageId) + '_')) return fail(404, 'not_found', 'Post Fanspage tidak ditemukan untuk akun ini');
              const raw = await graphGetFallback(`https://graph.facebook.com/v21.0/${graphId(postId)}/comments?fields=id,message,from{id,name},created_time,like_count,comment_count,is_hidden,permalink_url&limit=${limit}`, token, metaToken);
              return json({ data: raw.data || [], next_cursor: raw.paging?.next ? raw.paging?.cursors?.after || null : null });
            }
            const feed = await fb(`/published_posts?fields=id,permalink_url,comments.limit(50){id,message,from{id,name},created_time,like_count,comment_count,is_hidden,permalink_url}&limit=${Math.min(limit, 25)}`);
            const data = [];
            for (const post of feed.data || []) for (const c of post.comments?.data || []) {
              data.push({ ...c, post_id: post.id, permalink: c.permalink_url || post.permalink_url || null, platform: 'facebook' });
            }
            return json({ data });
          }
          if (path === '/v1/facebook/reply' && method === 'POST') {
            const commentId = body.comment_id || body.id;
            if (!commentId || !body.text) return fail(400, 'invalid', 'comment_id dan text wajib diisi');
            const r = await graphCall(`https://graph.facebook.com/v21.0/${graphId(commentId)}/comments`, token, { message: body.text });
            return json({ ok: true, id: r.id, platform: 'facebook' });
          }
        } catch (err) { return socialErr(err); }
      }
      // --- Komentar & inbox terpadu (state lokal engagement) ---
      if (path === '/v1/comments' || path.startsWith('/v1/comments/')
          || path.startsWith('/v1/inbox/')) {
        const wsIds = (await accessibleWorkspaces(env,{id:apiUserId}))
          .filter(w=>canWorkspaceRole(w.role,permissionForRoute(method,path))).map(w=>w.id);
        const engArgs = { userId: apiUserId, workspaceIds: wsIds };
        const engFail = (err) => fail(err.status || 400, err.code || 'engagement_failed', err.message);
        try {
          await ensureEngagementSchema(env);
          if (path === '/v1/comments/counts' && method === 'GET') {
            return json(await commentCounts(env, engArgs));
          }
          if (path === '/v1/comments/sync' && method === 'GET') {
            return json(await lastEngagementSync(env, { userId: apiUserId, kind: 'comments' }));
          }
          if (path === '/v1/comments/sync' && method === 'POST') {
            const wanted = Array.isArray(body.account_ids)
              ? body.account_ids.map(String).slice(0, 100) : null;
            let destinations = await engagementDestinations(env, apiUserId, wsIds,
              ['facebook', 'instagram', 'youtube', 'threads', 'tiktok', 'linkedin', 'pinterest', 'x', 'discord', 'telegram']);
            if (wanted) destinations = destinations.filter((d) => wanted.includes(d.id));
            if (body.platform) destinations = destinations.filter((d) => d.platform === body.platform);
            const result = await syncEngagement(env, {
              userId: apiUserId, kind: 'comments',
              sources: commentSyncSources(env, apiUserId, destinations),
              upsert: upsertComments,
            });
            return json({ ...result, counts: await commentCounts(env, engArgs) });
          }
          if (path === '/v1/comments/resolve' && method === 'POST') {
            return json(await resolveComments(env, { ...engArgs, body }));
          }
          if (path === '/v1/comments/resolve-all' && method === 'POST') {
            return json(await resolveAllComments(env, { ...engArgs, body }));
          }
          const commentMatch = path.match(/^\/v1\/comments\/([^/]+)(\/(reply|hide|like))?$/);
          if (commentMatch && !['counts', 'sync', 'resolve', 'resolve-all', 'reply'].includes(commentMatch[1])) {
            const id = decodeURIComponent(commentMatch[1]);
            const action = commentMatch[3];
            if (!action && method === 'GET') return json({ data: await getComment(env, { ...engArgs, id }) });
            if (!action && method === 'PATCH') return json({ data: await updateComment(env, { ...engArgs, id, body }) });
            if (action === 'reply' && method === 'POST') {
              return json(await replyToComment(env, {
                ...engArgs, id, body,
                action: async (row, message) => {
                  if (row.platform === 'facebook') {
                    const { token } = await facebookContext(env, row.destination_id, apiUserId);
                    return graphCall(`https://graph.facebook.com/v21.0/${graphId(row.platform_comment_id)}/comments`, token, { message });
                  }
                  if (row.platform === 'instagram') {
                    const { token } = await instagramContext(env, row.destination_id, apiUserId);
                    return graphCall(`https://graph.facebook.com/v21.0/${graphId(row.platform_comment_id)}/replies`, token, { message });
                  }
                  if (row.platform === 'tiktok') {
                    const destination = await ownedDestination(env, apiUserId, row.destination_id);
                    if (!destination) throw Object.assign(new Error('Akun TikTok tidak ditemukan'), { code: 'not_found', status: 404 });
                    return mutateTikTokBusinessComment(env, destination, 'reply', {
                      video_id: row.platform_post_id, comment_id: row.platform_comment_id, text: message });
                  }
                  if (row.platform === 'linkedin') {
                    const destination = await ownedDestination(env, apiUserId, row.destination_id);
                    if (!destination) throw Object.assign(new Error('Akun LinkedIn tidak ditemukan'), { code: 'not_found', status: 404 });
                    const out = await linkedinOrganizationComment(env, destination, {
                      postId: row.platform_post_id, text: message,
                      parentCommentId: row.platform_comment_id || null, ownerUserId: apiUserId });
                    return { id: out.comment_id };
                  }
                  if (row.platform === 'threads' || row.platform === 'youtube') {
                    const target = row.platform === 'threads' ? '/v1/threads/reply' : '/v1/youtube/reply';
                    const payload = row.platform === 'threads'
                      ? { post_id: row.platform_comment_id, text: message, destination_id: row.destination_id }
                      : { comment_id: row.platform_comment_id, text: message, destination_id: row.destination_id };
                    const inner = await handleRequest(new Request(url.origin + target, {
                      method: 'POST',
                      headers: { authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' },
                      body: JSON.stringify(payload),
                    }), env);
                    const data = await inner.json().catch(() => ({}));
                    if (!inner.ok) throw Object.assign(
                      new Error(data.error?.message || 'Balas komentar gagal'),
                      { code: data.error?.code || 'failed', status: inner.status });
                    return data;
                  }
                  if (['x', 'discord', 'telegram'].includes(row.platform)) {
                    const destination = await ownedDestination(env, apiUserId, row.destination_id);
                    if (!destination) throw Object.assign(new Error('Akun tujuan tidak ditemukan'), { code: 'not_found', status: 404 });
                    const replyFn = row.platform === 'x' ? xReply : row.platform === 'discord' ? discordReply : telegramReply;
                    const result = await replyFn(env, destination, { text: message, replyToId: row.platform_comment_id }, apiUserId);
                    return { id: result.provider_message_id };
                  }
                  throw Object.assign(new Error(`Balas komentar ${row.platform} belum didukung`),
                    { code: 'platform_not_supported', status: 422 });
                },
              }));
            }
            if ((action === 'hide' || action === 'like') && method === 'POST') {
              const value = action === 'hide' ? body.hidden !== false : body.liked !== false;
              return json(await moderateComment(env, {
                ...engArgs, id, kind: action, value,
                action: async (row, v) => {
                  if (action === 'hide' && row.platform === 'facebook') {
                    const { token } = await facebookContext(env, row.destination_id, apiUserId);
                    return graphCall(`https://graph.facebook.com/v21.0/${graphId(row.platform_comment_id)}`, token, { is_hidden: v });
                  }
                  if (action === 'hide' && row.platform === 'instagram') {
                    const { token } = await instagramContext(env, row.destination_id, apiUserId);
                    return graphCall(`https://graph.facebook.com/v21.0/${graphId(row.platform_comment_id)}`, token, { hide: v });
                  }
                  if (action === 'hide' && row.platform === 'threads') {
                    const { token } = await threadsContext(env, row.destination_id, apiUserId);
                    return graphCall(`https://graph.threads.net/v1.0/${graphId(row.platform_comment_id)}/manage_reply`, token, { hide: v });
                  }
                  if (action === 'hide' && row.platform === 'youtube') {
                    const { token } = await youtubeContext(env, row.destination_id, apiUserId);
                    const res = await fetch('https://www.googleapis.com/youtube/v3/comments/setModerationStatus?'
                      + new URLSearchParams({ id: row.platform_comment_id,
                          moderationStatus: v ? 'rejected' : 'published' }),
                      { method: 'POST', headers: { authorization: 'Bearer ' + token } });
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}));
                      throw platformError(data.error?.message || `Moderasi komentar YouTube gagal HTTP ${res.status} (butuh scope youtube.force-ssl)`, res.status);
                    }
                    return { ok: true };
                  }
                  if (action === 'like' && row.platform === 'facebook') {
                    const { token } = await facebookContext(env, row.destination_id, apiUserId);
                    if (v) return graphCall(`https://graph.facebook.com/v21.0/${graphId(row.platform_comment_id)}/likes`, token, {});
                    const res = await fetch(`https://graph.facebook.com/v21.0/${graphId(row.platform_comment_id)}/likes`,
                      { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok || data.error) throw platformError(data.error?.message || `HTTP ${res.status}`, res.status, res.headers, data.error?.code);
                    return data;
                  }
                  if (row.platform === 'tiktok') {
                    const destination = await ownedDestination(env, apiUserId, row.destination_id);
                    if (!destination) throw Object.assign(new Error('Akun TikTok tidak ditemukan'), { code: 'not_found', status: 404 });
                    return mutateTikTokBusinessComment(env, destination, action, {
                      video_id: row.platform_post_id, comment_id: row.platform_comment_id,
                      action: action === 'hide' ? (v ? 'HIDE' : 'UNHIDE') : (v ? 'LIKE' : 'UNLIKE') });
                  }
                  throw Object.assign(new Error(
                    `${action === 'hide' ? 'Sembunyikan' : 'Sukai'} komentar ${row.platform} tidak disediakan API resmi yang terhubung`),
                    { code: 'platform_not_supported', status: 422 });
                },
              }));
            }
          }
          if (path === '/v1/inbox/saved-replies' && method === 'GET') {
            return json(await listSavedReplies(env, { userId: apiUserId }));
          }
          if (path === '/v1/inbox/saved-replies' && method === 'POST') {
            return json({ data: await createSavedReply(env, { userId: apiUserId, body }) }, 201);
          }
          const savedMatch = path.match(/^\/v1\/inbox\/saved-replies\/([^/]+)$/);
          if (savedMatch && (method === 'PUT' || method === 'PATCH')) {
            return json({ data: await updateSavedReply(env, { userId: apiUserId, id: decodeURIComponent(savedMatch[1]), body }) });
          }
          if (savedMatch && method === 'DELETE') {
            return json(await deleteSavedReply(env, { userId: apiUserId, id: decodeURIComponent(savedMatch[1]) }));
          }
          if (path === '/v1/inbox/conversations' && method === 'GET') {
            let sync = null;
            const lastInboxSync = await lastEngagementSync(env, { userId: apiUserId, kind: 'inbox' });
            const refreshDue = !lastInboxSync.started_at
              || Date.now() - Date.parse(lastInboxSync.started_at) > 60_000;
            if (url.searchParams.get('refresh') !== 'false' && refreshDue) {
              const destinations = await engagementDestinations(env, apiUserId, wsIds, ['facebook', 'instagram']);
              const wanted = url.searchParams.get('account_id');
              const sources = conversationSyncSources(env, apiUserId,
                wanted ? destinations.filter((d) => d.id === wanted) : destinations);
              if (sources.length) {
                sync = await syncEngagement(env, {
                  userId: apiUserId, kind: 'inbox', sources, upsert: upsertConversations,
                }).catch((err) => ({ status: 'failed', errors: [{ code: err.code || 'sync_failed', message: err.message }] }));
              }
            }
            const page = await listConversations(env, {
              ...engArgs, query: Object.fromEntries(url.searchParams),
            });
            return json({ ...page, sync });
          }
          if (path === '/v1/inbox/conversations/resolve' && method === 'POST') {
            return json(await resolveConversations(env, { ...engArgs, body }));
          }
          const convMatch = path.match(/^\/v1\/inbox\/conversations\/([^/]+)(\/(messages|typing))?$/);
          if (convMatch && convMatch[1] !== 'resolve') {
            const id = decodeURIComponent(convMatch[1]);
            const sub = convMatch[3];
            if (!sub && method === 'GET') return json({ data: await getConversation(env, { ...engArgs, id }) });
            if (!sub && method === 'PATCH') return json({ data: await updateConversation(env, { ...engArgs, id, body }) });
            if (sub === 'messages' && method === 'GET') {
              return json(await listMessages(env, {
                ...engArgs, conversationId: id, query: Object.fromEntries(url.searchParams),
              }));
            }
            if (sub === 'messages' && method === 'POST') {
              try {
                return json(await sendDm(env, {
                  ...engArgs, conversationId: id, body,
                  idempotencyKey: request.headers.get('idempotency-key'),
                  action: (conv, message, attachment) => dmPlatformAction(env, apiUserId, conv, message, attachment),
                }), 201);
              } catch (err) {
                if (err.message_row) {
                  return json({ error: { code: err.code, message: err.message }, data: [err.message_row] },
                    err.status || 502);
                }
                throw err;
              }
            }
            if (sub === 'typing' && method === 'POST') {
              if (typeof body.typing !== 'boolean') return fail(400, 'invalid_typing', 'typing wajib boolean');
              const conv = await getConversation(env, { ...engArgs, id });
              if (!conv.contact.platform_id) return fail(422, 'contact_missing', 'Kontak percakapan tidak punya id platform');
              const senderAction = body.typing ? 'typing_on' : 'typing_off';
              if (conv.platform === 'instagram') {
                const { igId, token } = await instagramContext(env, conv.destination_id, apiUserId);
                await graphCall(`https://graph.facebook.com/v21.0/${graphId(igId)}/messages`, token,
                  { recipient: { id: conv.contact.platform_id }, sender_action: senderAction });
              } else if (conv.platform === 'facebook') {
                const { pageId, token } = await facebookContext(env, conv.destination_id, apiUserId);
                await graphCall(`https://graph.facebook.com/v21.0/${graphId(pageId)}/messages`, token,
                  { recipient: { id: conv.contact.platform_id }, sender_action: senderAction });
              } else {
                return fail(422, 'platform_not_supported', `Indikator mengetik ${conv.platform} belum didukung`);
              }
              return json({ ok: true, typing: body.typing });
            }
          }
          const msgMatch = path.match(/^\/v1\/inbox\/messages\/([^/]+)\/(retry|react)$/);
          if (msgMatch && msgMatch[2] === 'retry' && method === 'POST') {
            try {
              return json(await retryDm(env, {
                ...engArgs, messageId: decodeURIComponent(msgMatch[1]),
                action: (conv, message, attachment) => dmPlatformAction(env, apiUserId, conv, message, attachment),
              }));
            } catch (err) {
              if (err.message_row) {
                return json({ error: { code: err.code, message: err.message }, data: [err.message_row] },
                  err.status || 502);
              }
              throw err;
            }
          }
          if (msgMatch && msgMatch[2] === 'react' && method === 'POST') {
            const reaction = body.remove === true || body.reaction === null ? null
              : typeof body.reaction === 'string' ? body.reaction.trim() : '';
            if (reaction !== null && !['love', 'like', 'laugh', 'wow', 'sad', 'angry', 'dislike'].includes(reaction)
                && [...reaction].length > 2) {
              return fail(400, 'invalid_reaction', 'reaction wajib love/like/laugh/wow/sad/angry/dislike, satu emoji, atau remove:true');
            }
            const { message, conv } = await getDmMessage(env,
              { ...engArgs, messageId: decodeURIComponent(msgMatch[1]) });
            if (!['instagram', 'facebook'].includes(conv.platform)) {
              return fail(422, 'platform_not_supported', `Reaksi DM ${conv.platform} tidak disediakan API resmi yang terhubung`);
            }
            if (!message.platform_message_id || !conv.contact_platform_id) {
              return fail(422, 'platform_message_missing', 'Pesan belum punya id platform/kontak untuk direaksi');
            }
            const payload = dmReactionPayload(conv.contact_platform_id, message.platform_message_id, reaction);
            if (conv.platform === 'instagram') {
              const { igId, token } = await instagramContext(env, conv.destination_id, apiUserId);
              await graphCall(`https://graph.facebook.com/v21.0/${graphId(igId)}/messages`, token, payload);
            } else {
              const { pageId, token } = await facebookContext(env, conv.destination_id, apiUserId);
              await graphCall(`https://graph.facebook.com/v21.0/${graphId(pageId)}/messages`, token,
                { ...payload, messaging_type: 'RESPONSE' });
            }
            const updated = await setDmReaction(env,
              { ...engArgs, messageId: message.id, reaction });
            return json({ ok: true, data: updated });
          }
          const attMatch = path.match(/^\/v1\/inbox\/messages\/([^/]+)\/attachments\/(\d+)$/);
          if (attMatch && method === 'GET') {
            const att = await getDmAttachment(env, {
              ...engArgs, messageId: decodeURIComponent(attMatch[1]), index: attMatch[2],
            });
            return new Response(null, {
              status: 302,
              headers: { location: att.url, 'referrer-policy': 'no-referrer', 'cache-control': 'private, no-store' },
            });
          }
          if (path === '/v1/comments' && method === 'GET'
              && !url.searchParams.get('platform') && !url.searchParams.get('destination_id')
              && !url.searchParams.get('media_id')) {
            return json(await listComments(env, {
              ...engArgs, query: Object.fromEntries(url.searchParams),
            }));
          }
        } catch (err) { return engFail(err); }
      }
      if (path === '/v1/comments' && method === 'GET') {
        const cPlatform = url.searchParams.get('platform');
        if (cPlatform === 'youtube') return handleRequest(new Request(url.origin + '/v1/youtube/comments?' + new URLSearchParams([...url.searchParams].filter(([k]) => k !== 'platform')), { headers: { authorization: request.headers.get('authorization') || '' } }), env);
        if (cPlatform === 'threads' || cPlatform === 'instagram') {
          const q = new URLSearchParams(url.searchParams); q.delete('platform');
          const target = cPlatform === 'threads' ? '/v1/threads/replies' : '/v1/instagram/comments';
          if (cPlatform === 'threads' && !q.get('post_id')) return fail(400, 'invalid', 'Komentar Threads butuh post_id');
          const inner = await handleRequest(new Request(url.origin + target + '?' + q, { headers: { authorization: request.headers.get('authorization') || '' } }), env);
          return inner;
        }
        try {
          const { destination, pageId, token, metaToken } = await facebookContext(env, url.searchParams.get('destination_id'), apiUserId);
          const limit = Math.min(Number(url.searchParams.get('limit')) || 10, 50);
          const feed = await graphGetFallback(`https://graph.facebook.com/v21.0/${graphId(pageId)}/published_posts?fields=id,message,created_time,permalink_url,comments.limit(50){id,message,from{id,name},created_time,like_count,comment_count}&limit=${limit}`, token, metaToken);
          const data = [];
          for (const post of feed.data || []) for (const c of post.comments?.data || []) data.push({ id: c.id, post_id: post.id, post_message: post.message || null, permalink_url: post.permalink_url || null, message: c.message, from: c.from || null, created_time: c.created_time, like_count: c.like_count || 0, reply_count: c.comment_count || 0, destination_id: destination.id, platform: 'facebook' });
          return json({ data });
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      if (path === '/v1/ideas' || path.startsWith('/v1/ideas/') || path === '/v1/idea-columns' || path.startsWith('/v1/idea-columns/')) {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar ide terisolasi per user');
        try {
          if ((path === '/v1/ideas' || path === '/v1/ideas/board') && method === 'GET') return json(await listIdeas(env, apiUserId, url.searchParams.get('workspace_id') || undefined));
          if (path === '/v1/ideas' && method === 'POST') return json({ data: await createIdea(env, apiUserId, body) }, 201);
          if (path === '/v1/idea-columns' && method === 'GET') return json(await listIdeaColumns(env, apiUserId, url.searchParams.get('workspace_id') || undefined));
          if (path === '/v1/idea-columns' && method === 'POST') return json({ data: await createIdeaColumn(env, apiUserId, body) }, 201);
          const colMatch = path.match(/^\/v1\/idea-columns\/([^/]+)$/);
          if (colMatch && method === 'PATCH') return json({ data: await updateIdeaColumn(env, apiUserId, decodeURIComponent(colMatch[1]), body) });
          if (colMatch && method === 'DELETE') return json({ data: await deleteIdeaColumn(env, apiUserId, decodeURIComponent(colMatch[1]), url.searchParams.get('workspace_id') || body.workspace_id || undefined) });
          const ideaMatch = path.match(/^\/v1\/ideas\/([^/]+)(\/(move|to-post))?$/);
          if (ideaMatch) {
            const ideaId = decodeURIComponent(ideaMatch[1]);
            if (!ideaMatch[2] && method === 'GET') return json({ data: await getIdea(env, apiUserId, ideaId, url.searchParams.get('workspace_id') || undefined) });
            if (!ideaMatch[2] && method === 'PATCH') return json({ data: await updateIdea(env, apiUserId, ideaId, body) });
            if (!ideaMatch[2] && method === 'DELETE') return json({ data: await deleteIdea(env, apiUserId, ideaId, url.searchParams.get('workspace_id') || body.workspace_id || undefined) });
            if (ideaMatch[3] === 'move' && method === 'POST') return json({ data: await moveIdea(env, apiUserId, ideaId, body) });
            if (ideaMatch[3] === 'to-post' && method === 'POST') return json({ data: await ideaToPost(env, apiUserId, ideaId, body) }, 201);
          }
        } catch (err) { return fail(err.status || 400, err.code || 'ideas_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk ideas');
      }
      if (path === '/v1/calendar' && method === 'GET') {
        try {
          return json(await calendarPosts(env, { ownerUserId: apiUserId,
            view: url.searchParams.get('view') || 'month',
            date: url.searchParams.get('date') || undefined,
            from: url.searchParams.get('from') || undefined,
            to: url.searchParams.get('to') || undefined,
            timezone: url.searchParams.get('timezone') || 'Asia/Jakarta',
          }));
        } catch (err) { return fail(err.status || 400, err.code || 'calendar_failed', err.message); }
      }
      if (path === '/v1/posts/import-csv' && method === 'POST') {
        const csvKey = request.headers.get('idempotency-key');
        let csvClaim = null;
        try {
          if (csvKey) {
            const hash = await sha256(JSON.stringify(body));
            csvClaim = await claimIdempotency(env, { userId: apiUserId, route: 'POST /v1/posts/import-csv', key: csvKey, requestHash: hash });
            if (csvClaim.state === 'conflict') return fail(409, 'idempotency_conflict', 'Idempotency-Key sama tetapi isi permintaan berbeda');
            if (!csvClaim.claimed && csvClaim.response_body) return new Response(csvClaim.response_body, { status: csvClaim.response_status || 200, headers: { 'content-type': 'application/json; charset=utf-8', 'idempotency-replayed': 'true' } });
            if (!csvClaim.claimed) return fail(409, 'idempotency_in_progress', 'Permintaan dengan Idempotency-Key sama sedang diproses');
          }
          const result = await importPostsCsv(env, apiUserId, body);
          if (csvClaim) await completeIdempotency(env, { userId: apiUserId, route: 'POST /v1/posts/import-csv', key: csvKey, responseStatus: 200, responseBody: result }).catch(() => {});
          return json(result);
        } catch (err) {
          if (csvClaim?.claimed) await releaseIdempotency(env, { userId: apiUserId, route: 'POST /v1/posts/import-csv', key: csvKey }).catch(() => {});
          return fail(err.status || 400, err.code || 'import_failed', err.message);
        }
      }
      if (path === '/v1/shopee' || path.startsWith('/v1/shopee/')) {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar produk affiliate terisolasi per user');
        const origin = trustedOrigin(request, url);
        const query = Object.fromEntries(url.searchParams);
        try {
          if (path === '/v1/shopee/products' && method === 'GET') return json(await listAffiliateProducts(env, apiUserId, { ...query, origin }));
          if (path === '/v1/shopee/products' && method === 'POST') return json({ data: await createAffiliateProduct(env, apiUserId, body, origin) }, 201);
          if (path === '/v1/shopee/products/import-offer' && method === 'POST') return json({ data: await importShopeeOffer(env, apiUserId, body, { origin }) }, 201);
          if (path === '/v1/shopee/credentials' && method === 'GET') return json({ data: await shopeeCredentialsStatus(env, apiUserId) });
          if (path === '/v1/shopee/credentials' && (method === 'PUT' || method === 'POST')) return json({ data: await setShopeeCredentials(env, apiUserId, body) });
          if (path === '/v1/shopee/credentials' && method === 'DELETE') return json({ data: await deleteShopeeCredentials(env, apiUserId) });
          if (path === '/v1/shopee/product-offers' && method === 'GET') return json({ data: await shopeeProductOffers(env, apiUserId, query) });
          if (path === '/v1/shopee/generate-short-link' && method === 'POST') return json({ data: await shopeeGenerateShortLink(env, apiUserId, body, { origin }) });
          if (path === '/v1/shopee/conversion-report' && method === 'GET') return json({ data: await shopeeConversionReport(env, apiUserId, query) });
          const statsMatch = path.match(/^\/v1\/shopee\/products\/([^/]+)\/stats$/);
          if (statsMatch && method === 'GET') return json({ data: await affiliateProductStats(env, apiUserId, decodeURIComponent(statsMatch[1]), { ...query, origin }) });
          const toPostMatch = path.match(/^\/v1\/shopee\/products\/([^/]+)\/to-post$/);
          if (toPostMatch && method === 'POST') return json({ data: await affiliateProductToPost(env, apiUserId, decodeURIComponent(toPostMatch[1]), body, origin) }, 201);
          const productMatch = path.match(/^\/v1\/shopee\/products\/([^/]+)$/);
          if (productMatch && method === 'GET') return json({ data: await getAffiliateProduct(env, apiUserId, decodeURIComponent(productMatch[1]), { ...query, origin }) });
          if (productMatch && method === 'PATCH') return json({ data: await updateAffiliateProduct(env, apiUserId, decodeURIComponent(productMatch[1]), body, origin) });
          if (productMatch && method === 'DELETE') return json({ data: await deleteAffiliateProduct(env, apiUserId, decodeURIComponent(productMatch[1]), { workspace_id: query.workspace_id, delete_short_link: query.delete_short_link === 'true' || query.delete_short_link === '1' }) });
        } catch (err) { return fail(err.status || 400, err.code || 'shopee_affiliate_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk shopee affiliate');
      }
      if (path === '/v1/links' || path.startsWith('/v1/links/')) {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar link terisolasi per user');
        const origin = trustedOrigin(request, url);
        try {
          if (path === '/v1/links' && method === 'GET') return json(await listLinks(env, apiUserId, url.searchParams.get('workspace_id') || undefined, origin));
          if (path === '/v1/links' && method === 'POST') return json({ data: await createLink(env, apiUserId, body, origin) }, 201);
          const statsMatch = path.match(/^\/v1\/links\/([^/]+)\/stats$/);
          if (statsMatch && method === 'GET') return json(await linkStats(env, apiUserId, decodeURIComponent(statsMatch[1]), { workspace_id: url.searchParams.get('workspace_id') || undefined, days: url.searchParams.get('days') || 30, origin }));
          const linkMatch = path.match(/^\/v1\/links\/([^/]+)$/);
          if (linkMatch && method === 'GET') return json({ data: await getLink(env, apiUserId, decodeURIComponent(linkMatch[1]), url.searchParams.get('workspace_id') || undefined, origin) });
          if (linkMatch && method === 'PATCH') return json({ data: await updateLink(env, apiUserId, decodeURIComponent(linkMatch[1]), body, origin) });
          if (linkMatch && method === 'DELETE') return json({ data: await deleteLink(env, apiUserId, decodeURIComponent(linkMatch[1]), url.searchParams.get('workspace_id') || undefined) });
        } catch (err) { return fail(err.status || 400, err.code || 'links_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk links');
      }
      if (path === '/v1/media' && method === 'GET') { const ws=await accessibleWsIds(env,apiUserId); return json(await listMedia(env,{userId:apiUserId,workspaceIds:ws,workspaceId:url.searchParams.get('workspace_id')||undefined,limit:Number(url.searchParams.get('limit'))||50,offset:Number(url.searchParams.get('offset'))||0})); }
      if (path === '/v1/media/usage' && method === 'GET') {
        try { const plan=await planForUser(env,apiUserId); return json({data:await mediaUsage(env,{userId:apiUserId,workspaceId:url.searchParams.get('workspace_id')||null,workspaceIds:await accessibleWsIds(env,apiUserId),plan:plan.plan})}); }
        catch(err){return failErr(err,'media_usage_failed');}
      }
      if (path === '/v1/media/bulk-delete' && method === 'POST') {
        try { return json({data:await bulkDeleteMedia(env,{userId:apiUserId,workspaceIds:await accessibleWsIds(env,apiUserId),ids:body.ids??body.media_ids})}); }
        catch(err){return failErr(err,'media_bulk_delete_failed');}
      }
      // Kontrak presigned/chunked: rute ada, tetapi belum aktif tanpa
      // kredensial S3 R2 + sesi multipart; jawab 503 jujur, tanpa URL/sesi
      // karangan dan tanpa baris metadata yatim.
      if (path === '/v1/media/uploads' && method === 'POST') {
        try {
          if (body.workspace_id) { const ws=await accessibleWsIds(env,apiUserId); if (!ws.includes(body.workspace_id)) return fail(403,'not_workspace_member','Kamu bukan anggota workspace ini'); }
          assertChunkedUploadAvailable(env,{kind:'uploads',contentType:body.content_type,sizeBytes:body.size_bytes});
        } catch(err){return failErr(err,'media_upload_session_failed');}
      }
      const mediaPartMatch=path.match(/^\/v1\/media\/([^/]+)\/parts\/([^/]+)$/);
      if (mediaPartMatch && method === 'PUT') {
        try { assertChunkedUploadAvailable(env,{kind:'part',id:decodeURIComponent(mediaPartMatch[1]),part:mediaPartMatch[2]}); }
        catch(err){return failErr(err,'media_part_failed');}
      }
      const mediaCompleteMatch=path.match(/^\/v1\/media\/([^/]+)\/complete$/);
      if (mediaCompleteMatch && method === 'POST') {
        try { assertChunkedUploadAvailable(env,{kind:'complete',id:decodeURIComponent(mediaCompleteMatch[1])}); }
        catch(err){return failErr(err,'media_complete_failed');}
      }
      const mediaMatch=path.match(/^\/v1\/media\/([^/]+)$/);
      if(mediaMatch&&method==='GET'){const ws=await accessibleWsIds(env,apiUserId);const asset=await getMedia(env,{id:decodeURIComponent(mediaMatch[1]),userId:apiUserId,workspaceIds:ws});return asset?json({data:asset}):fail(404,'not_found','Media tidak ditemukan');}
      if(mediaMatch&&method==='PATCH'){try{const ws=await accessibleWsIds(env,apiUserId);const asset=await updateMedia(env,{id:decodeURIComponent(mediaMatch[1]),userId:apiUserId,workspaceIds:ws,patch:body});return asset?json({data:asset}):fail(404,'not_found','Media tidak ditemukan');}catch(err){return failErr(err,'media_update_failed');}}
      if(mediaMatch&&method==='DELETE'){try{const ws=await accessibleWsIds(env,apiUserId);const ok=await deleteMedia(env,{id:decodeURIComponent(mediaMatch[1]),userId:apiUserId,workspaceIds:ws});return ok?json({ok:true,data:ok}):fail(404,'not_found','Media tidak ditemukan');}catch(err){return failErr(err,'media_delete_failed');}}

      if (path === '/v1/inbox' && method === 'GET') {
        const platform = (url.searchParams.get('platform') || 'facebook').toLowerCase();
        const limit = Math.min(Number(url.searchParams.get('limit')) || 20, 50);
        try {
          if (platform === 'instagram') {
            const { destination, igId, token } = await instagramContext(env, url.searchParams.get('destination_id'), apiUserId);
            const conv = await graphGet(`https://graph.facebook.com/v21.0/${graphId(igId)}/conversations?platform=instagram&fields=id,updated_time,participants,messages.limit(5){id,message,from{id,username},created_time}&limit=${limit}`, token);
            return json({ data: (conv.data || []).map(c => ({ id: c.id, updated_time: c.updated_time, participants: c.participants?.data || [], messages: c.messages?.data || [], destination_id: destination.id, platform: 'instagram' })) });
          }
          const { destination, pageId, token, metaToken } = await facebookContext(env, url.searchParams.get('destination_id'), apiUserId);
          const conv = await graphGetFallback(`https://graph.facebook.com/v21.0/${graphId(pageId)}/conversations?fields=id,updated_time,participants,messages.limit(5){id,message,from{id,name},created_time}&limit=${limit}`, token, metaToken);
          return json({ data: (conv.data || []).map(c => ({ id: c.id, updated_time: c.updated_time, participants: c.participants?.data || [], messages: c.messages?.data || [], destination_id: destination.id, platform: 'facebook' })) });
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message + (platform === 'instagram' ? ' (inbox Instagram butuh izin instagram_manage_messages dan akun Instagram Pro terhubung)' : ' (DM butuh izin pages_messaging di aplikasi Meta)')); }
      }
      const replyMatch = path.match(/^\/v1\/replies\/([^/]+)$/);
      if (replyMatch && method === 'GET') {
        const wsIds = await accessibleWsIds(env, apiUserId);
        const reply = await getQueuedReply(env, { userId: apiUserId, workspaceIds: wsIds, id: decodeURIComponent(replyMatch[1]) });
        return reply ? json({ data: reply }) : fail(404, 'not_found', 'Balasan tidak ditemukan');
      }
      const contactMatch = path.match(/^\/v1\/accounts\/([^/]+)\/contacts\/([^/]+)$/);
      if (contactMatch && method === 'GET') {
        const destination = await ownedDestination(env, apiUserId, decodeURIComponent(contactMatch[1]));
        if (!destination || !['instagram', 'facebook'].includes(destination.platform)) return fail(404, 'not_found', 'Akun Instagram/Facebook tidak ditemukan');
        const wsIds = await accessibleWsIds(env, apiUserId);
        const contact = await getDmContact(env, { userId: apiUserId, workspaceIds: wsIds,
          destinationId: destination.id, platform: destination.platform,
          contactPlatformId: decodeURIComponent(contactMatch[2]) });
        return contact ? json({ data: contact }) : fail(404, 'not_found', 'Kontak belum pernah tersinkronisasi dari percakapan DM akun ini');
      }

      if (path === '/v1/shopee-seller/status' && method === 'GET') {
        const spaces = await accessibleWorkspaces(env,{id:apiUserId});
        const shops = await listShopeeSellerShops(env, apiUserId, spaces).catch(() => []);
        return json({ data: { ...shopeeSellerStatus(env, shops), shops } });
      }
      if (path === '/v1/shopee-seller/shops' && method === 'GET') {
        const spaces = await accessibleWorkspaces(env,{id:apiUserId});
        return json({ data: await listShopeeSellerShops(env, apiUserId, spaces) });
      }
      if (path === '/v1/shopee-seller/chat/status' && method === 'GET') {
        return json({ data: shopeeSellerChatStatus(env) });
      }
      const shopeeChatMatch = path.match(/^\/v1\/shopee-seller\/shops\/([^/]+)\/chat\/(conversations|conversations\/([^/]+)\/messages|send|drafts|drafts\/([^/]+)\/(approve|reject))$/);
      if (shopeeChatMatch) {
        const spaces = await accessibleWorkspaces(env,{id:apiUserId});
        const row = await getShopeeSellerShop(env, apiUserId, decodeURIComponent(shopeeChatMatch[1]), spaces, permissionForRoute(method,path));
        if (!row) return fail(404, 'not_found', 'Toko Shopee Seller tidak ditemukan');
        const kind = shopeeChatMatch[2];
        try {
          if (kind === 'conversations' && method === 'GET') return json({ data: await listShopeeSellerChatConversations(env, row,
            Object.fromEntries(url.searchParams), { sync: url.searchParams.get('sync') !== 'false' }) });
          if (kind.startsWith('conversations/') && method === 'GET') return json({ data: await listShopeeSellerChatMessages(env, row,
            decodeURIComponent(shopeeChatMatch[3]), Object.fromEntries(url.searchParams),
            { sync: url.searchParams.get('sync') !== 'false' }) });
          if (kind === 'send' && method === 'POST') return json({ data: await sendShopeeSellerChatMessage(env, row, body, { user_id: apiUserId }) });
          if (kind === 'drafts' && method === 'GET') return json({ data: await listShopeeSellerChatDrafts(env, row) });
          if (kind === 'drafts' && method === 'POST') return json({ data: await createShopeeSellerChatDraft(env, row, body, { user_id: apiUserId }) }, 201);
          if (kind.startsWith('drafts/') && method === 'POST') return json({ data: await decideShopeeSellerChatDraft(env, row,
            decodeURIComponent(shopeeChatMatch[4]), shopeeChatMatch[5], { user_id: apiUserId }) });
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk chat Shopee Seller ini');
        } catch (err) { return fail(err.status || 502, err.code || 'shopee_seller_chat_failed', err.message); }
      }
      const shopeeSellerMatch = path.match(/^\/v1\/shopee-seller\/shops\/([^/]+)(?:\/(refresh|shop\/info|shop\/profile|products\/[a-z-]+|orders\/[a-z-]+|logistics\/[a-z-]+|payment\/[a-z-]+|discounts\/[a-z-]+|returns\/[a-z-]+))?$/);
      if (shopeeSellerMatch) {
        const spaces = await accessibleWorkspaces(env,{id:apiUserId});
        const row = await getShopeeSellerShop(env, apiUserId, decodeURIComponent(shopeeSellerMatch[1]), spaces, permissionForRoute(method,path));
        if (!row) return fail(404, 'not_found', 'Toko Shopee Seller tidak ditemukan');
        const kind = shopeeSellerMatch[2] || '';
        try {
          if (!kind && method === 'DELETE') return json({ data: await disconnectShopeeSellerShop(env, row) });
          if (kind === 'refresh' && method === 'POST') {
            await refreshShopeeSellerToken(env, row);
            const fresh = await getShopeeSellerShop(env, apiUserId, row.id, spaces);
            return json({ data: { ok: true, shop_id: row.shop_id, expires_at: fresh?.expires_at || null } });
          }
          const operation = SHOPEE_SELLER_OPERATIONS[kind];
          if (!operation) return fail(404, 'shopee_seller_operation_not_found', 'Operasi Shopee Seller tidak dikenal');
          if (method !== operation.method) return fail(405, 'method_not_allowed', 'Method tidak didukung untuk operasi Shopee Seller ini');
          const input = method === 'GET'
            ? Object.fromEntries([...url.searchParams.keys()].map((key) => {
                const values = url.searchParams.getAll(key);
                return [key, values.length > 1 ? values : values[0]];
              }))
            : body;
          return json({ data: await callShopeeSeller(env, row, kind, input) });
        } catch (err) { return fail(err.status || 502, err.code || 'shopee_seller_failed', err.message); }
      }
      const tiktokBusinessMatch = path.match(/^\/v1\/accounts\/([^/]+)\/tiktok-business\/(status|comments|comments\/reply|comments\/like|comments\/hide|comments\/delete|insights\/account|insights\/videos|audience|webhook\/subscribe)$/);
      if (tiktokBusinessMatch) {
        const destination = await ownedDestination(env, apiUserId, decodeURIComponent(tiktokBusinessMatch[1]));
        if (!destination || destination.platform !== 'tiktok') return fail(404, 'not_found', 'Akun TikTok tidak ditemukan');
        const kind = tiktokBusinessMatch[2];
        if (!resourceAllowed(apiUserId,await accessibleWorkspaces(env,{id:apiUserId}),destination,permissionForRoute(method,path))) return fail(403,'forbidden','Izin workspace tidak cukup.');
        try {
          if (kind === 'status' && method === 'GET') {
            const row = await getTikTokBusinessConnection(env, destination.id).catch(() => null);
            return json({ data: { account_id: destination.id, ...tiktokBusinessStatus(env, row),
              connect_path: tiktokBusinessConfig(env).configured
                ? `/auth/tiktok-business/start?destination_id=${encodeURIComponent(destination.id)}` : null } });
          }
          if (kind === 'status' && method === 'DELETE') return json({ data: await disconnectTikTokBusiness(env, destination) });
          if (kind === 'comments' && method === 'GET') return json(await listTikTokBusinessComments(env, destination, {
            video_id: url.searchParams.get('video_id'), include_replies: url.searchParams.get('include_replies') === 'true',
            status: url.searchParams.get('status'), sort_field: url.searchParams.get('sort_field'),
            sort_order: url.searchParams.get('sort_order'), cursor: url.searchParams.get('cursor'),
            limit: url.searchParams.get('limit'),
          }));
          if (kind.startsWith('comments/') && (method === 'POST' || method === 'DELETE')) {
            return json({ data: await mutateTikTokBusinessComment(env, destination,
              kind.slice('comments/'.length), { ...body,
                video_id: body.video_id || url.searchParams.get('video_id'),
                comment_id: body.comment_id || url.searchParams.get('comment_id') }) });
          }
          if (kind === 'insights/account' && method === 'GET') return json({ data: await tiktokBusinessAccountInsights(env, destination, {
            start_date: url.searchParams.get('start_date'), end_date: url.searchParams.get('end_date') }) });
          if (kind === 'insights/videos' && method === 'GET') return json(await tiktokBusinessVideoInsights(env, destination, {
            video_id: url.searchParams.get('video_id'), cursor: url.searchParams.get('cursor'),
            limit: url.searchParams.get('limit') }));
          if (kind === 'audience' && method === 'GET') return json({ data: await tiktokBusinessDemographics(env, destination, {
            start_date: url.searchParams.get('start_date'), end_date: url.searchParams.get('end_date') }) });
          if (kind === 'webhook/subscribe' && method === 'POST') return json({ data: await subscribeTikTokBusinessWebhook(
            env, destination, `${trustedOrigin(request, url)}/webhooks/tiktok-business`) });
          return fail(405, 'method_not_allowed', 'Method tidak didukung untuk TikTok Business');
        } catch (err) { return fail(err.status || 502, err.code || 'tiktok_business_failed', err.message); }
      }
      const tiktokMatch = path.match(/^\/v1\/accounts\/([^/]+)\/tiktok\/(creator-info|publishing-limit|music|videos|audience|comments|insight-history)(?:\/([^/]+))?$/);
      const tiktokStatusMatch = path.match(/^\/v1\/accounts\/([^/]+)\/tiktok\/publish-status\/([^/]+)$/);
      if ((tiktokMatch || tiktokStatusMatch) && method === 'GET') {
        const match = tiktokMatch || tiktokStatusMatch;
        const destination = await ownedDestination(env, apiUserId, decodeURIComponent(match[1]));
        if (!destination || destination.platform !== 'tiktok') return fail(404, 'not_found', 'Akun TikTok tidak ditemukan');
        try {
          if (tiktokMatch?.[2] === 'music') return json({ data: tiktokMusicCapability() });
          if (tiktokMatch?.[2] === 'comments') {
            if (!resourceAllowed(apiUserId,await accessibleWorkspaces(env,{id:apiUserId}),destination,permissionForRoute(method,path))) return fail(403,'forbidden','Izin workspace tidak cukup.');
            if (!url.searchParams.get('video_id')) {
              const row = await getTikTokBusinessConnection(env, destination.id).catch(() => null);
              const status = tiktokBusinessStatus(env, row);
              if (!status.configured || !row) throw Object.assign(new Error(status.note || 'Sambungkan TikTok Business untuk membaca komentar.'), { status: 503, code: status.configured ? 'tiktok_business_not_connected' : 'tiktok_business_not_configured' });
              throw Object.assign(new Error('video_id wajib diisi untuk membaca komentar TikTok.'), { status: 400, code: 'video_id_required' });
            }
            return json(await listTikTokBusinessComments(env, destination, {
              video_id: url.searchParams.get('video_id'), include_replies: url.searchParams.get('include_replies') === 'true',
              cursor: url.searchParams.get('cursor'), limit: url.searchParams.get('limit') }));
          }
          if (tiktokMatch?.[2] === 'insight-history') return json({ data: { account_id: destination.id,
            ...(await tikTokInsightHistory(env.DB, destination.user_id || apiUserId, destination.id, Object.fromEntries(url.searchParams))) } });
          const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: apiUserId, destination });
          if (!token) return fail(401, 'needs_reauth', 'TikTok belum terhubung atau token kedaluwarsa');
          if (tiktokStatusMatch) return json({ data: await tiktokPublishStatus(token, decodeURIComponent(tiktokStatusMatch[2])) });
          if (tiktokMatch[2] === 'creator-info') return json({ data: await tiktokCreatorInfo(token) });
          if (tiktokMatch[2] === 'publishing-limit') return json({ data: await tiktokPublishingLimit(token, env) });
          if (tiktokMatch[2] === 'audience') {
            const row = await getTikTokBusinessConnection(env, destination.id).catch(() => null);
            if (row && tiktokBusinessConfig(env).configured) {
              const demographics = await tiktokBusinessDemographics(env, destination, {
                start_date: url.searchParams.get('start_date'), end_date: url.searchParams.get('end_date') });
              return json({ data: { ...(await tiktokAudience(token, destination)),
                demographics_available: demographics.demographics_available, demographics } });
            }
            return json({ data: await tiktokAudience(token, destination) });
          }
          if (tiktokMatch[2] === 'videos' && tiktokMatch[3]) return json({ data: await tiktokVideo(token, decodeURIComponent(tiktokMatch[3])) });
          if (tiktokMatch[2] === 'videos') return json(await tiktokVideos(token, { cursor: url.searchParams.get('cursor'), limit: url.searchParams.get('limit') }));
        } catch (err) { return fail(err.status || 502, err.code || 'tiktok_failed', err.message); }
      }
      const accountExact = path.match(/^\/v1\/accounts\/([^/]+)\/(best-times|history|posts|publishing-limit|stories|boards)(?:\/([^/]+)(\/media)?)?$/);
      const waveLimit = path.match(/^\/v1\/accounts\/([^/]+)\/(instagram|facebook|threads|youtube|linkedin|pinterest)\/publishing-limit$/);
      const ALL_PLATFORMS = ['tiktok', ...WAVE_PLATFORMS, 'linkedin', 'pinterest'];
      if ((accountExact || waveLimit) && (method === 'GET' || (accountExact?.[2] === 'boards' && method === 'POST'))) {
        const match = accountExact || waveLimit;
        const kind = waveLimit ? 'publishing-limit' : accountExact[2];
        const destination = await ownedDestination(env, apiUserId, decodeURIComponent(match[1]));
        if (!destination || !ALL_PLATFORMS.includes(destination.platform)
            || (waveLimit && destination.platform !== waveLimit[2])
            || (kind === 'boards' && destination.platform !== 'pinterest')) {
          return fail(404, 'not_found', 'Akun tidak ditemukan untuk rute ini');
        }
        try {
          if (kind === 'boards') {
            if (method === 'POST') return json({ data: await pinterestCreateBoard(env, destination, body, apiUserId) }, 201);
            const token = await pinterestToken(env, destination.connection_id, apiUserId);
            const boards = await pinterestBoards(env, token, Math.min(Number(url.searchParams.get('limit')) || 100, 100));
            return json({ data: boards.map(normalizePinterestBoard), account_id: destination.id,
              boards_write: (await pinterestPublishingLimit(env, destination, apiUserId)).boards_write });
          }
          if (kind === 'publishing-limit') {
            if (destination.platform === 'tiktok') {
              const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: apiUserId, destination });
              if (!token) return fail(401, 'needs_reauth', 'TikTok belum terhubung atau token kedaluwarsa');
              return json({ data: { account_id: destination.id, platform: 'tiktok',
                ...(await tiktokPublishingLimit(token, env)), local_today_utc: await localTodayUtc(env, destination.id) } });
            }
            if (destination.platform === 'linkedin') return json({ data: await linkedinPublishingLimit(env, destination, apiUserId) });
            if (destination.platform === 'pinterest') return json({ data: await pinterestPublishingLimit(env, destination, apiUserId) });
            return json({ data: await wavePublishingLimit(env, apiUserId, destination) });
          }
          if (kind === 'stories') {
            if (destination.platform !== 'instagram') return fail(422, 'platform_not_supported', `Stories ${destination.platform} tidak dibuka API resmi yang terhubung`);
            const { igId, token } = await instagramContext(env, destination.id, apiUserId);
            const raw = await igGet(`${graphId(igId)}/stories?fields=id,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp,username&limit=100`, token);
            return json({ data: raw.data || [], account_id: destination.id, platform: 'instagram',
              note: 'Story aktif 24 jam; insight lewat /v1/instagram/story-insights selama story hidup.' });
          }
          if (destination.platform === 'tiktok') {
            const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: apiUserId, destination });
            if (!token) return fail(401, 'needs_reauth', 'TikTok belum terhubung atau token kedaluwarsa');
            if (kind === 'best-times') {
              const videos = []; let cursor; let truncated = false;
              const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 90, 7), 365);
              const cutoff = Date.now() - days * 86400000;
              for (let page = 0; page < 25; page++) {
                const result = await tiktokVideos(token, { cursor, limit: 20 });
                videos.push(...result.data);
                const oldest = Math.min(...result.data.map((v) => Number(v.create_time) * 1000).filter(Number.isFinite));
                if (!result.has_more || !result.cursor || oldest < cutoff) { truncated = Boolean(result.has_more && oldest >= cutoff); break; }
                cursor = result.cursor; if (page === 24) truncated = true;
              }
              return json({ data: { account_id: destination.id, platform: 'tiktok', truncated,
                ...tikTokBestTimes(videos, { timezone: url.searchParams.get('timezone') || 'Asia/Jakarta', days }) } });
            }
            if (accountExact[3]) {
              const video = await tiktokVideo(token, decodeURIComponent(accountExact[3]));
              const known = await knownTikTokDeliveries(env, destination.id);
              const post = normalizeTikTokPlatformPost(video, destination, known);
              return json({ data: accountExact[4] ? { account_id: destination.id, platform_post_id: post.platform_post_id,
                ...post.media, share_url: post.share_url, embed_link: post.embed_link } : post });
            }
            const page = await tikTokPlatformPage(env, apiUserId, destination, { cursor: url.searchParams.get('cursor'), limit: url.searchParams.get('limit') || 20 });
            return json({ ...page, next_cursor: page.has_more ? page.cursor : null });
          }
          if (['linkedin', 'pinterest'].includes(destination.platform)) {
            const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 25, 1), 100);
            if (kind === 'best-times') {
              const page = await platformHistoryPage(env, apiUserId, destination, { limit: 100 });
              const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 90, 7), 365);
              return json({ data: { account_id: destination.id, truncated: page.data.length >= 100,
                ...platformBestTimes(page.data, { timezone: url.searchParams.get('timezone') || 'Asia/Jakarta', days, platform: destination.platform }) } });
            }
            if (accountExact[3]) {
              const postId = decodeURIComponent(accountExact[3]);
              const known = await knownPlatformDeliveries(env, destination.id);
              const raw = destination.platform === 'linkedin'
                ? await linkedinPostById(env, destination, postId, apiUserId)
                : { ...(await pinterestPinById(env, destination, postId, apiUserId)) };
              if (destination.platform === 'pinterest') raw.text = raw.description;
              const post = normalizePlatformPost(destination.platform, raw, destination, known);
              return json({ data: accountExact[4] ? { account_id: destination.id, platform_post_id: post.platform_post_id,
                ...post.media, share_url: post.share_url, link: post.link } : post });
            }
            const page = await platformHistoryPage(env, apiUserId, destination, { limit });
            return json({ ...page, next_cursor: null });
          }
          if (accountExact[3]) {
            const post = await waveSinglePost(env, apiUserId, destination, decodeURIComponent(accountExact[3]));
            return json({ data: accountExact[4] ? { account_id: destination.id, platform: destination.platform,
              platform_post_id: post.platform_post_id, ...post.media, share_url: post.share_url } : post });
          }
          if (kind === 'best-times') {
            const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 90, 7), 365);
            const cutoff = Date.now() - days * 86400000;
            const collected = []; let cursor; let truncated = false;
            for (let pageNo = 0; pageNo < 10; pageNo++) {
              const page = await wavePlatformPage(env, apiUserId, destination, { cursor, limit: 50 });
              collected.push(...page.data);
              const oldest = Math.min(...page.data.map((post) => Date.parse(post.published_at || '')).filter(Number.isFinite));
              if (!page.has_more || !page.cursor || oldest < cutoff) { truncated = Boolean(page.has_more && oldest >= cutoff); break; }
              cursor = page.cursor; if (pageNo === 9) truncated = true;
            }
            return json({ data: { account_id: destination.id, platform: destination.platform, truncated,
              ...bestTimesFromPosts(collected, { timezone: url.searchParams.get('timezone') || 'Asia/Jakarta', days }) } });
          }
          const page = await wavePlatformPage(env, apiUserId, destination, { cursor: url.searchParams.get('cursor'), limit: url.searchParams.get('limit') || 25 });
          return json({ ...page, next_cursor: page.has_more ? page.cursor : null });
        } catch (err) { return fail(err.status || 502, err.code || 'platform_failed', err.message); }
      }
      if (path === '/v1/platform-posts' && method === 'GET') {
        try {
          const requested = [url.searchParams.get('account_id'), url.searchParams.get('account_ids')]
            .filter(Boolean).join(',').split(',').map((id) => id.trim()).filter(Boolean);
          if (requested.length > 5) return fail(400, 'invalid_accounts', 'Pilih maksimal 5 akun');
          const platformFilter = (url.searchParams.get('platform') || '').toLowerCase() || null;
          if (platformFilter && !ALL_PLATFORMS.includes(platformFilter)) {
            return fail(400, 'invalid_platform', 'platform tidak dikenal');
          }
          let destinations;
          if (requested.length) {
            destinations = [];
            for (const id of [...new Set(requested)]) {
              const destination = await ownedDestination(env, apiUserId, id);
              if (!destination || !ALL_PLATFORMS.includes(destination.platform)
                  || (platformFilter && destination.platform !== platformFilter)) {
                return fail(404, 'not_found', 'Akun tidak ditemukan untuk platform-posts');
              }
              destinations.push(destination);
            }
          } else {
            const platforms = platformFilter ? [platformFilter] : ALL_PLATFORMS;
            const { results } = await env.DB.prepare(
              `SELECT * FROM destinations WHERE platform IN (${platforms.map(() => '?').join(',')}) ORDER BY created_at,id LIMIT 50`)
              .bind(...platforms).all();
            const [wsIds, legacy] = await Promise.all([accessibleWsIds(env, apiUserId), legacyOwnerId(env).catch(() => null)]);
            destinations = (results || []).filter((row) => canAccessDestination(row, apiUserId, wsIds, legacy));
            const workspaceId = url.searchParams.get('workspace_id');
            if (workspaceId) destinations = destinations.filter((row) => row.workspace_id === workspaceId);
            destinations = destinations.slice(0, 5);
          }
          const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 100);
          const pages = []; const errors = [];
          for (const destination of destinations) {
            try {
              let cursor; const collected = [];
              for (let pageNo = 0; pageNo < 5 && collected.length < limit; pageNo++) {
                const result = destination.platform === 'tiktok'
                  ? await tikTokPlatformPage(env, apiUserId, destination, { cursor, limit: 20 })
                  : ['linkedin', 'pinterest'].includes(destination.platform)
                    ? await platformHistoryPage(env, apiUserId, destination, { cursor, limit: 20 })
                    : await wavePlatformPage(env, apiUserId, destination, { cursor, limit: 50 });
                collected.push(...result.data);
                if (!result.has_more || !result.cursor) break;
                cursor = result.cursor;
              }
              pages.push({ data: collected });
            } catch (err) { errors.push({ account_id: destination.id, platform: destination.platform,
              code: err.code || 'platform_failed', message: err.message }); }
          }
          const from = url.searchParams.get('from'); const to = url.searchParams.get('to');
          if ((from && !Number.isFinite(Date.parse(from))) || (to && !Number.isFinite(Date.parse(to)))
            || (from && to && Date.parse(from) >= Date.parse(to))) {
            return fail(400, 'invalid_date_range', 'from dan to wajib tanggal valid dengan from sebelum to');
          }
          let data = mergeWavePosts(pages);
          if (from) data = data.filter((post) => post.published_at && post.published_at >= new Date(from).toISOString());
          if (to) data = data.filter((post) => post.published_at && post.published_at < new Date(to).toISOString());
          if (url.searchParams.get('external_only') === 'true') data = data.filter((post) => post.external);
          return json({ data: data.slice(0, limit), accounts: destinations.map((row) => row.id), errors,
            source: 'official_platform_apis',
            note: 'Post eksternal ditandai external=true. URL media hanya yang dibuka API resmi platform.' });
        } catch (err) { return fail(err.status || 502, err.code || 'platform_posts_failed', err.message); }
      }
      if (path === '/v1/tiktok/creators/lookup' && method === 'GET') {
        const lookup = tikTokCreatorLookupUnavailable(env);
        return json({ data: { query: url.searchParams.get('handle') || url.searchParams.get('q') || null,
          status: 'unavailable', reason_code: 'TTO_PARTNER_ACCESS_REQUIRED', ...lookup } }, 503);
      }
      if (path === '/v1/profiles' || path.startsWith('/v1/profiles/')) {
        try {
          if (path === '/v1/profiles' && method === 'GET') {
            return json(await listProfiles(env, apiUserId, {
              external_id: url.searchParams.get('external_id'),
              limit: url.searchParams.get('limit'),
              cursor: url.searchParams.get('cursor'),
            }));
          }
          if (path === '/v1/profiles' && method === 'POST') {
            const { profile, created } = await createProfile(env, apiUserId, body);
            return json({ data: profile }, created ? 201 : 200);
          }
          const profileConnect = path.match(/^\/v1\/profiles\/([^/]+)\/connect-links$/);
          if (profileConnect && method === 'POST') {
            const profile = await getProfileWorkspace(env, apiUserId, decodeURIComponent(profileConnect[1]));
            if (body.headless !== undefined && body.headless !== false) {
              try {
                return json({ data:await agencyLinks(env,apiUserId,profile,body,trustedOrigin(request,url)) },201);
              } catch (err) {
                if (err.status>=400 && err.status<500 && err.code) return failErr(err);
                return fail(503,'agency_connect_unavailable','Periksa kesiapan layanan sambungan.');
              }
            }
            const requested = Array.isArray(body.platforms) && body.platforms.length
              ? body.platforms : Object.keys(CONNECT_PLATFORMS);
            const platforms = [];
            for (const raw of requested) {
              const name = String(raw || '').trim().toLowerCase();
              const canonical = normalizeConnectPlatform(name === 'linkedin_page' ? 'linkedin' : name);
              if (!canonical) return fail(400, 'invalid_platform', `Platform tidak dikenal: ${name}`);
              if (!platforms.includes(canonical)) platforms.push(canonical);
            }
            const origin = trustedOrigin(request, url);
            const links = [];
            for (const platform of platforms) {
              links.push(await createConnectLink(env, apiUserId, {
                platform, workspace_id: profile.id, label: profile.name,
                single_use: true, expires_minutes: 30,
                redirect_url: body.redirect_url || null, state: body.state || null,
              }, origin));
            }
            return json({ data: {
              profile_id: profile.id, external_id: profile.external_id,
              expires_at: links[0]?.expires_at || null,
              connect_url: links.length === 1 ? links[0].connect_url : null,
              links,
            } }, 201);
          }
          const profileMatch = path.match(/^\/v1\/profiles\/([^/]+)$/);
          if (profileMatch && method === 'GET') {
            return json({ data: await getProfileWorkspace(env, apiUserId, decodeURIComponent(profileMatch[1])) });
          }
          if (profileMatch && method === 'PATCH') {
            return json({ data: await updateProfileWorkspace(env, apiUserId, decodeURIComponent(profileMatch[1]), body) });
          }
          if (profileMatch && method === 'DELETE') {
            return json({ data: await deleteProfileWorkspace(env, apiUserId, decodeURIComponent(profileMatch[1])) });
          }
        } catch (err) { return fail(err.status || 400, err.code || 'profiles_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk /v1/profiles');
      }
      if (path === '/v1/connect/redirect-origins' || path.startsWith('/v1/connect/redirect-origins/')
          || path === '/v1/connect/settings') {
        try {
          if (path === '/v1/connect/redirect-origins' && method === 'GET') {
            return json({ data: await listRedirectOrigins(env, apiUserId) });
          }
          if (path === '/v1/connect/redirect-origins' && method === 'POST') {
            const { origin, created } = await createRedirectOrigin(env, apiUserId, body);
            return json({ data: origin }, created ? 201 : 200);
          }
          const originMatch = path.match(/^\/v1\/connect\/redirect-origins\/([^/]+)$/);
          if (originMatch && method === 'DELETE') {
            return json({ data: await deleteRedirectOrigin(env, apiUserId, decodeURIComponent(originMatch[1])) });
          }
          if (path === '/v1/connect/settings' && method === 'GET') {
            return json({ data: await getConnectSettings(env, apiUserId) });
          }
          if (path === '/v1/connect/settings' && method === 'PATCH') {
            return json({ data: await updateConnectSettings(env, apiUserId, body) });
          }
        } catch (err) { return fail(err.status || 400, err.code || 'connect_settings_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk /v1/connect');
      }
      if (path === '/v1/workspaces') {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar workspace terisolasi per user');
        if (method === 'GET') return json({ data: await listWorkspaces(env, apiUserId) });
        if (method === 'POST') {
          try { return json({ data: await createWorkspace(env, apiUserId, body) }, 201); }
          catch (err) { return fail(err.status || 400, err.code || 'invalid_workspace', err.message); }
        }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk /v1/workspaces');
      }
      if (path === '/v1/connect-links' || path.startsWith('/v1/connect-links/')) {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar tautan sambung terikat pemilik workspace');
        const origin = trustedOrigin(request, url);
        try {
          if (path === '/v1/connect-links' && method === 'GET') return json({ data: await listConnectLinks(env, apiUserId) });
          if (path === '/v1/connect-links' && method === 'POST') return json({ data: await createConnectLink(env, apiUserId, body, origin) }, 201);
          const revokeMatch = path.match(/^\/v1\/connect-links\/([^/]+)(\/revoke)?$/);
          if (revokeMatch && (method === 'DELETE' || (method === 'POST' && revokeMatch[2]))) {
            return json({ data: await revokeConnectLink(env, apiUserId, decodeURIComponent(revokeMatch[1])) });
          }
        } catch (err) { return fail(err.status || 400, err.code || 'connect_link_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk /v1/connect-links');
      }
      const wsMembers = path.match(/^\/v1\/workspaces\/([^/]+)\/(members|invites)(?:\/([^/]+))?$/);
      if (wsMembers) {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar workspace terisolasi per user');
        const apiUser = await env.DB.prepare('SELECT id, email, name FROM users WHERE id = ?').bind(apiUserId).first();
        if (!apiUser) return fail(403, 'api_key_not_bound_to_user', 'Pemilik API key tidak ditemukan');
        const wsId = wsMembers[1] === 'main' ? undefined : decodeURIComponent(wsMembers[1]);
        const origin = trustedOrigin(request, url);
        try {
          if (wsMembers[2] === 'members' && method === 'GET' && !wsMembers[3]) return json({ data: await listMembers(env, apiUser, wsId) });
          if (wsMembers[2] === 'members' && method === 'DELETE' && wsMembers[3]) return json({ data: await removeMember(env, apiUser, wsId, decodeURIComponent(wsMembers[3])) });
          if (wsMembers[2] === 'invites' && method === 'POST' && !wsMembers[3]) return json({ data: await inviteMember(env, apiUser, { workspaceId: wsId, email: body.email, role: body.role, origin }) }, 201);
          if (wsMembers[2] === 'invites' && method === 'DELETE' && wsMembers[3]) return json({ data: await revokeInvite(env, apiUser, wsId, decodeURIComponent(wsMembers[3])) });
        } catch (err) { return fail(err.status || 400, err.code || 'workspace_members_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk anggota workspace');
      }
      const wsDetail = path.match(/^\/v1\/workspaces\/([^/]+)$/);
      if (wsDetail) {
        const wsId = decodeURIComponent(wsDetail[1]);
        try {
          if (method === 'GET') return json({ data: await getProfileWorkspace(env, apiUserId, wsId) });
          if (method === 'PATCH') return json({ data: await updateProfileWorkspace(env, apiUserId, wsId, body) });
          if (method === 'DELETE') return json({ data: await deleteProfileWorkspace(env, apiUserId, wsId) });
        } catch (err) { return fail(err.status || 400, err.code || 'workspace_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk workspace ini');
      }
      if (path === '/v1/automations/run' && method === 'POST') {
        try {
          return json(await pollAutomations(env, {
            ownerUserId: apiUserId,
            platform: body.platform ? String(body.platform).toLowerCase() : null,
            destinationId: body.destination_id || null,
            limit: Math.min(Number(body.limit) || 10, 25),
          }));
        } catch (err) { return fail(err.status || 502, err.code || 'failed', err.message); }
      }
      if (path === '/v1/automations/status' && method === 'GET') {
        try {
          const listed = await listAutomations(env, apiUserId, url.searchParams.get('workspace_id') || undefined);
          const runs = await listAutomationRuns(env, apiUserId, { workspace_id: listed.workspace_id, limit: 10 });
          const ws = await accessibleWsIds(env, apiUserId); const ph = ws.map(() => '?').join(',') || "''";
          const { results: accounts } = await env.DB.prepare(
            `SELECT id, platform, name, username FROM destinations WHERE platform IN ('instagram','facebook','threads','youtube','tiktok') AND (user_id = ? OR workspace_id IN (${ph})) ORDER BY platform, created_at`
          ).bind(apiUserId, ...ws).all().catch(() => ({ results: [] }));
          return json({
            workspace_id: listed.workspace_id,
            rules: listed.data, accounts, recent_runs: runs.data,
            webhook: {
              url: 'https://bereskonten.pages.dev/webhooks/meta',
              verify_token_configured: Boolean(env.META_WEBHOOK_VERIFY_TOKEN),
              app_secret_configured: Boolean(env.META_APP_SECRET),
              note: 'Webhook aktif setelah callback URL + verify token didaftarkan di Meta app (object instagram: comments, messages; object page: feed, messages) dan akun disubscribe. Polling cron tiap 5 menit berjalan sebagai cadangan untuk aturan aktif.',
            },
            polling: { cron: 'tiap 5 menit', only_active_rules: true },
            limits: { anti_spam: 'sekali per pengomentar per postingan per aturan', max_sends_per_rule_per_hour: 50, comment_max_age_days: 7 },
          });
        } catch (err) { return fail(err.status || 400, err.code || 'automation_status_failed', err.message); }
      }
      if (path === '/v1/automations/runs' && method === 'GET') {
        try {
          return json(await listAutomationRuns(env, apiUserId, {
            workspace_id: url.searchParams.get('workspace_id') || undefined,
            automation_id: url.searchParams.get('automation_id') || undefined,
            limit: url.searchParams.get('limit') || undefined,
          }));
        } catch (err) { return fail(err.status || 400, err.code || 'automation_runs_failed', err.message); }
      }
      if (path === '/v1/automations/test' && method === 'POST') {
        try { return json({ data: testAutomation(body) }); }
        catch (err) { return fail(err.status || 400, err.code || 'automation_test_failed', err.message); }
      }
      if (path === '/v1/automations/subscribe-webhook' && method === 'POST') {
        // Subscribe Fanspage ke webhook app; field Instagram comments/messages
        // diatur di Meta app webhook object instagram.
        try {
          const { destination, pageId, token } = await facebookContext(env, body.destination_id, apiUserId, 'inbox:send');
          const result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(pageId)}/subscribed_apps`, token,
            { subscribed_fields: ['feed', 'messages', 'messaging_postbacks'] });
          return json({ ok: true, destination_id: destination.id, page_id: pageId, result });
        } catch (err) { return fail(err.status || 502, err.code || 'subscribe_failed', err.message); }
      }
      if (path === '/v1/automations' || path.startsWith('/v1/automations/')) {
        if (!apiUserId) return fail(403, 'api_key_not_bound_to_user', 'API key ini belum terikat user. Buat API key baru dari dashboard agar otomatisasi terisolasi per user');
        try {
          if (path === '/v1/automations' && method === 'GET') return json(await listAutomations(env, apiUserId, url.searchParams.get('workspace_id') || undefined));
          if (path === '/v1/automations' && method === 'POST') return json({ data: await createAutomation(env, apiUserId, body) }, 201);
          const autoRunsMatch = path.match(/^\/v1\/automations\/([^/]+)\/runs$/);
          if (autoRunsMatch && method === 'GET') { const automation = await getAutomation(env, apiUserId, decodeURIComponent(autoRunsMatch[1]), url.searchParams.get('workspace_id') || undefined); return json(await listAutomationRuns(env, apiUserId, { workspace_id: automation.workspace_id, automation_id: automation.id, limit: url.searchParams.get('limit') || undefined })); }
          const autoMatch = path.match(/^\/v1\/automations\/([^/]+)$/);
          if (autoMatch && method === 'GET') return json({ data: await getAutomation(env, apiUserId, decodeURIComponent(autoMatch[1]), url.searchParams.get('workspace_id') || undefined) });
          if (autoMatch && method === 'PATCH') return json({ data: await updateAutomation(env, apiUserId, decodeURIComponent(autoMatch[1]), body) });
          if (autoMatch && method === 'DELETE') return json({ data: await deleteAutomation(env, apiUserId, decodeURIComponent(autoMatch[1]), url.searchParams.get('workspace_id') || undefined) });
        } catch (err) { return fail(err.status || 400, err.code || 'automations_failed', err.message); }
        return fail(405, 'method_not_allowed', 'Method tidak didukung untuk automations');
      }
      if (path === '/v1/referrals/events' && method === 'GET') {
        try { return json(await loadAttributions(env,apiUserId,url)); }
        catch { return fail(503,'attribution_unavailable','Catatan belum dapat dimuat.'); }
      }
      if (path === '/v1/webhooks' || path.startsWith('/v1/webhooks/')) {
        return webhookApi(env,apiUserId,request,path,body);
      }

      if (path === '/v1/insights/best-times' && method === 'GET') {
        const listed = await listPostingTimes(env, apiUserId, url.searchParams.get('workspace_id') || 'main');
        return json({ data: listed.data.map((t) => t.time), posting_times: listed.data, timezone: listed.timezone, workspace_id: listed.workspace_id });
      }
      if ((path === '/v1/media/from-url' || path === '/v1/media') && method === 'POST') {
        if (!body.url) return fail(400,'media_file_required','Kirim multipart field file ke POST /v1/media atau /v1/media/upload, atau JSON {url} untuk media dari URL publik');
        try{return json({data:await registerMediaFromUrl(env,{userId:apiUserId,workspaceId:body.workspace_id||null,workspaceIds:await accessibleWsIds(env,apiUserId),url:body.url,filename:body.filename,contentType:body.content_type,sizeBytes:body.size_bytes,altText:body.alt_text,width:body.width,height:body.height})},201);}catch(err){return failErr(err,'media_from_url_failed');}
      }
      if (path === '/v1/media/upload' && method === 'POST') return fail(400,'media_file_required','POST /v1/media/upload wajib multipart/form-data field file; untuk URL pakai POST /v1/media/from-url');
      if (path === '/v1/comments/reply' && method === 'POST') {
        if (body.platform === 'linkedin') {
          try {
            const destination = await destinationByPlatform(env, 'linkedin', body.destination_id, apiUserId);
            const out = await linkedinOrganizationComment(env, destination, {
              postId: body.post_id || body.platform_post_id, text: body.text,
              parentCommentId: body.comment_id || body.id || null, ownerUserId: apiUserId });
            return json({ ok: true, platform: 'linkedin', id: out.comment_id, ...out });
          } catch (err) { return fail(err.status || 502, err.code || 'linkedin_comment_failed', err.message); }
        }
        if (body.platform === 'youtube') return handleRequest(new Request(url.origin + '/v1/youtube/reply', { method: 'POST', headers: { authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' }, body: JSON.stringify({ comment_id: body.comment_id || body.id, text: body.text, destination_id: body.destination_id || null }) }), env);
        if (body.platform === 'threads' || body.platform === 'instagram') {
          const target = body.platform === 'threads' ? '/v1/threads/reply' : '/v1/instagram/reply';
          const payload = body.platform === 'threads' ? { post_id: body.post_id || body.id || body.comment_id, text: body.text, media_url: body.media_url, destination_id: body.destination_id } : { comment_id: body.comment_id || body.id, text: body.text, destination_id: body.destination_id };
          return handleRequest(new Request(url.origin + target, { method: 'POST', headers: { authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' }, body: JSON.stringify(payload) }), env);
        }
        const commentId = body.id || body.comment_id;
        if (!commentId || !body.text) return fail(400, 'invalid', 'id komentar dan text wajib diisi');
        try {
          const { token } = await facebookContext(env, body.destination_id, apiUserId, 'inbox:send');
          const result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(commentId)}/comments`, token, { message: body.text });
          return json({ ok: true, id: result.id });
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message + ' (balas komentar butuh izin pages_manage_engagement)'); }
      }
      if (path === '/v1/inbox/send' && method === 'POST') {
        const recipientId = body.recipient_id || body.conversation_id;
        if (!recipientId || !body.text) return fail(400, 'invalid', 'recipient_id (PSID) dan text wajib diisi');
        const platform = (body.platform || 'facebook').toLowerCase();
        try {
          if (platform === 'instagram') {
            const { igId, token } = await instagramContext(env, body.destination_id, apiUserId, 'inbox:send');
            const result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(igId)}/messages`, token, { recipient: { id: recipientId }, message: { text: body.text } });
            return json({ ok: true, platform, message_id: result.message_id || null, recipient_id: result.recipient_id || recipientId });
          }
          const { pageId, token } = await facebookContext(env, body.destination_id, apiUserId, 'inbox:send');
          const result = await graphCall(`https://graph.facebook.com/v21.0/${graphId(pageId)}/messages`, token, { recipient: { id: recipientId }, message: { text: body.text }, messaging_type: 'RESPONSE' });
          return json({ ok: true, platform, message_id: result.message_id || null, recipient_id: result.recipient_id || recipientId });
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message + (platform === 'instagram' ? ' (kirim DM Instagram butuh izin instagram_manage_messages dan jendela 24 jam)' : ' (kirim DM butuh izin pages_messaging dan jendela 24 jam)')); }
      }


      const accountMovePreviewMatch = path.match(/^\/v1\/accounts\/([^/]+)\/move-preview$/);
      if (accountMovePreviewMatch && method === 'GET') {
        try { return json({ data: await accountMovePreview(env, apiUserId, decodeURIComponent(accountMovePreviewMatch[1]), url.searchParams.get('profile_id') || undefined) }); }
        catch (err) { return fail(err.status || 400, err.code || 'account_move_preview_failed', err.message); }
      }
      const accountMoveMatch = path.match(/^\/v1\/accounts\/([^/]+)\/move$/);
      if (accountMoveMatch && method === 'POST') {
        try { return json({ data: await moveAccount(env, apiUserId, decodeURIComponent(accountMoveMatch[1]), body.profile_id || body.workspace_id) }); }
        catch (err) { return fail(err.status || 400, err.code || 'account_move_failed', err.message); }
      }
      const accountActivateMatch = path.match(/^\/v1\/accounts\/([^/]+)\/activate$/);
      if (accountActivateMatch && method === 'POST') {
        try { return json({ data: await activateAccount(env, apiUserId, decodeURIComponent(accountActivateMatch[1]), body.replace_account_id || body.replace_destination_id || null) }); }
        catch (err) { return fail(err.status || 400, err.code || 'account_activate_failed', err.message); }
      }
      const delAcc = path.match(/^\/v1\/accounts\/([^/]+)$/);
      if (delAcc && method === 'GET' && !['sync-meta','sync-threads','sync-youtube','sync-linkedin','sync-pinterest','sync-x','sync-discord','sync-telegram'].includes(delAcc[1])) {
        const account = await getAccount(env, apiUserId, decodeURIComponent(delAcc[1]));
        return account ? json({ data: account }) : fail(404, 'not_found', 'Akun tidak ditemukan untuk user ini');
      }
      if (delAcc && method === 'DELETE') {
        try { return json(await disconnectAccount(env, apiUserId, decodeURIComponent(delAcc[1]))); }
        catch (err) { return fail(err.status || 400, err.code || 'failed', err.message); }
      }
      if (path === '/v1/posts/counts' && method === 'GET') {
        const ws = await accessibleWsIds(env, apiUserId);
        return json(await scheduledPostCounts(env, { userId: apiUserId, workspaceIds: ws }));
      }
      if (path === '/v1/posts/cancel-scheduled' && method === 'POST') {
        const accountId = body.account_id ?? body.destination_id;
        if (!accountId || !(await ownedDestination(env, apiUserId, String(accountId)))) {
          return fail(400, 'account_not_found', 'account_id wajib akun milik pemanggil');
        }
        try {
          const ws = await accessibleWsIds(env, apiUserId);
          return json(await cancelScheduledForAccount(env, {
            userId: apiUserId, workspaceIds: ws, accountId: String(accountId),
            from: body.from, to: body.to, nowIso: now(),
          }));
        } catch (err) { return fail(err.status || 400, err.code || 'cancel_scheduled_failed', err.message); }
      }
      if (path === '/v1/destinations' && method === 'GET') {
        const pf = url.searchParams.get('platform');
        const ws = await accessibleWsIds(env, apiUserId); const ph = ws.map(() => '?').join(',') || "''";
        const { results } = pf
          ? await env.DB.prepare(`SELECT * FROM destinations WHERE platform = ? AND (user_id = ? OR workspace_id IN (${ph})) ORDER BY created_at`).bind(pf, apiUserId, ...ws).all()
          : await env.DB.prepare(`SELECT * FROM destinations WHERE user_id = ? OR workspace_id IN (${ph}) ORDER BY created_at`).bind(apiUserId, ...ws).all();
        return json({ data: results.map(publicDestination) });
      }
      if (path === '/v1/destinations' && method === 'POST') {
        if (['facebook','instagram'].includes(body.platform))
          return fail(422,'connect_required','Gunakan OAuth dan sinkronisasi Meta untuk memverifikasi akun.');
        if (!PLATFORMS.includes(body.platform)) return fail(400, 'invalid_platform', `platform harus salah satu: ${PLATFORMS.join(', ')}`);
        if (!body.name) return fail(400, 'invalid_name', 'name wajib diisi');
        if (body.platform === 'telegram' && !body.chat_id) return fail(400, 'invalid_chat_id', 'chat_id wajib untuk Telegram, mis. @namachannel');
        // Destination X/Discord/Telegram tidak boleh diklaim manual hanya
        // dengan id: wajib lewat connect/sync yang memverifikasi kepemilikan
        // (OAuth X, undangan bot Discord, bot token sendiri Telegram).
        if (['x', 'discord'].includes(body.platform) && !body.connection_id) {
          return fail(422, 'connect_required', `Destination ${body.platform} wajib dibuat lewat connect/sync resmi, bukan manual. Buka /auth/${body.platform}/start lalu sinkronkan.`);
        }
        if (body.platform === 'telegram' && !body.connection_id) {
          return fail(422, 'connect_required', 'Destination Telegram baru wajib lewat form bot sendiri di /auth/telegram/start agar kepemilikan bot dan izin chat terverifikasi (getChat/getChatMember).');
        }
        // Workspace tujuan wajib workspace yang bisa diakses pemanggil;
        // destination manual tidak boleh menempel ke workspace orang lain
        // (dan karenanya tidak bisa memakai token koneksi workspace itu).
        const destWorkspaceId = body.workspace_id && body.workspace_id !== 'main' ? String(body.workspace_id) : null;
        if (destWorkspaceId && !(await accessibleWsIds(env, apiUserId)).includes(destWorkspaceId)) {
          return fail(403, 'not_workspace_member', 'Kamu bukan anggota workspace ini');
        }
        let destConnectionId = null;
        if (body.connection_id) {
          const conn = await env.DB.prepare('SELECT id, platform, user_id, workspace_id FROM connections WHERE id = ?')
            .bind(String(body.connection_id)).first().catch(() => null);
          const wsIds = await accessibleWsIds(env, apiUserId);
          if (!conn || conn.platform !== (['facebook','instagram'].includes(body.platform)?'meta':body.platform) || (conn.user_id !== apiUserId && !(destWorkspaceId && conn.workspace_id === destWorkspaceId && wsIds.includes(conn.workspace_id)))) {
            return fail(403, 'forbidden', 'Koneksi ini bukan milik user/workspace ini');
          }
          destConnectionId = conn.id;
        }
        const id = crypto.randomUUID();
        try {
          await withAccountQuotaLock(env, apiUserId, async () => {
            await assertAccountLimit(env, apiUserId);
            await env.DB.prepare('INSERT INTO destinations (id, platform, name, chat_id, username, user_id, workspace_id, connection_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
              .bind(id, body.platform, body.name, body.chat_id || null, body.username || null, apiUserId || null, destWorkspaceId, destConnectionId, now(), now()).run();
          });
        } catch (err) { return fail(err.status || 403, err.code || 'account_limit_reached', err.message); }
        const row = await env.DB.prepare('SELECT * FROM destinations WHERE id = ?').bind(id).first();
        return json(publicDestination(row), 201);
      }
      const destMatch = path.match(/^\/v1\/destinations\/([^/]+)(\/test)?$/);
      if (destMatch) {
        const destination = await ownedDestination(env, apiUserId, destMatch[1]);
        if (!destination) return fail(404, 'not_found', 'Destination tidak ditemukan');
        if (destMatch[2] === '/test' && method === 'POST') {
          if (!AUTOMATIC_PLATFORMS.includes(destination.platform)) return fail(400, 'manual_platform', 'Platform ini masih manual, belum bisa tes otomatis');
          try {
            await guardPublishing(env.DB,destination);
            await reservePostQuota(env, apiUserId, 1);
            const result = await sendToPlatform(env, destination, { media_url: null, caption_variants: '{}' }, 'BeresKonten tersambung. Konten tayang, urusan beres.');
            return json({ ok: true, provider_message_id: result.provider_message_id });
          } catch (err) {
            if (!destination.connection_id && destination.platform!=='telegram' && err.code==='needs_reauth') return fail(502,'failed','Akun belum disambungkan. Hubungkan akun sosial terlebih dahulu.');
            return err.code==='needs_reauth' ? fail(403,'needs_reauth',reconnectMessage)
              : fail(502,'failed','Periksa hasil di platform sebelum mengirim lagi.');
          }
        }
        if (method === 'GET') return json(publicDestination(destination));
        if (method === 'DELETE') {
          await env.DB.prepare('DELETE FROM destinations WHERE id = ?').bind(destination.id).run();
          return json({ ok: true });
        }
      }

      if (path === '/v1/posts' && method === 'GET') {
        try {
          const ws = await accessibleWsIds(env, apiUserId); const ph = ws.map(() => '?').join(',') || "''";
          const where = [`(user_id = ? OR workspace_id IN (${ph}))`];
          const args = [apiUserId, ...ws];
          const status = mapPostStatusFilter(url.searchParams.get('status'));
          const exclude = mapPostStatusFilter(url.searchParams.get('exclude_status'));
          if (status === 'publishing') {
            where.push("EXISTS (SELECT 1 FROM deliveries WHERE post_id = posts.id AND status = 'sending')");
          } else if (status) { where.push('status = ?'); args.push(status); }
          if (exclude === 'publishing') {
            where.push("NOT EXISTS (SELECT 1 FROM deliveries WHERE post_id = posts.id AND status = 'sending')");
          } else if (exclude) { where.push('status != ?'); args.push(exclude); }
          const accountId = url.searchParams.get('account_id');
          const from = url.searchParams.get('from'); const to = url.searchParams.get('to');
          const sort = url.searchParams.get('sort') || 'newest';
          if (!['newest', 'scheduled'].includes(sort)) return fail(400, 'invalid_sort', 'sort harus newest atau scheduled');
          let limit; let cursor = null;
          if (from || to) {
            if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))
                || Date.parse(from) >= Date.parse(to) || Date.parse(to) - Date.parse(from) > 45 * 86400000) {
              return fail(400, 'invalid_range', 'from/to wajib ISO, from sebelum to, maksimal 45 hari');
            }
            if (url.searchParams.get('cursor')) return fail(400, 'invalid_cursor', 'cursor tidak dipakai bersama from/to');
            where.push('COALESCE(scheduled_at, created_at) >= ? AND COALESCE(scheduled_at, created_at) < ?');
            args.push(new Date(from).toISOString(), new Date(to).toISOString());
            limit = parseLimit(url.searchParams.get('limit'), { fallback: 100, max: 500 });
          } else {
            limit = parseLimit(url.searchParams.get('limit'), { fallback: 20, max: 100 });
            cursor = decodeCursor(url.searchParams.get('cursor'));
            if (cursor) {
              if (sort === 'scheduled') {
                where.push('(COALESCE(scheduled_at, created_at) > ? OR (COALESCE(scheduled_at, created_at) = ? AND id > ?))');
              } else {
                where.push('(created_at < ? OR (created_at = ? AND id < ?))');
              }
              args.push(cursor.created_at, cursor.created_at, cursor.id);
            }
          }
          const order = (from || to)
            ? 'COALESCE(scheduled_at, created_at) ASC, id ASC'
            : sort === 'scheduled'
              ? 'COALESCE(scheduled_at, created_at) ASC, id ASC'
              : 'created_at DESC, id DESC';
          // account_id difilter di aplikasi dari destination_ids JSON;
          // ambil batch lebih besar lalu potong jujur dengan next_cursor.
          const fetchLimit = accountId ? Math.min(1000, (limit + 1) * 5) : limit + 1;
          const { results } = await env.DB.prepare(
            `SELECT * FROM posts WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ?`,
          ).bind(...args, fetchLimit).all();
          let rows = results || [];
          if (accountId) {
            rows = rows.filter((row) => {
              try { return JSON.parse(row.destination_ids || '[]').map(String).includes(String(accountId)); }
              catch { return false; }
            });
          }
          const page = rows.slice(0, limit);
          const last = page[page.length - 1];
          const hasMore = rows.length > limit;
          return json({
            data: page.map(publicPost),
            next_cursor: hasMore && last && !(from || to)
              ? encodeCursor({ created_at: sort === 'scheduled' ? (last.scheduled_at || last.created_at) : last.created_at, id: last.id })
              : null,
          });
        } catch (err) { return fail(err.status || 400, err.code || 'invalid_query', err.message); }
      }
      if (path === '/v1/posts' && method === 'POST') {
        const idempotencyKey = request.headers.get('idempotency-key');
        let hash = null;
        let idemClaim=null;
        // Validasi gagal = klaim dilepas, client boleh perbaiki isi lalu
        // coba lagi dengan Idempotency-Key yang sama.
        const idemFail = async (status, code, message) => {
          if (idemClaim?.claimed) await releaseIdempotency(env, { userId: apiUserId, route: 'POST /v1/posts', key: idempotencyKey }).catch(() => {});
          return fail(status, code, message);
        };
        if (idempotencyKey && !/^[A-Za-z0-9_-]{1,128}$/.test(idempotencyKey)) return fail(400, 'invalid_idempotency_key', 'Idempotency-Key wajib 1-128 karakter [A-Za-z0-9_-]');
        if (idempotencyKey) { hash=await sha256(JSON.stringify(body)); idemClaim=await claimIdempotency(env,{userId:apiUserId,route:'POST /v1/posts',key:idempotencyKey,requestHash:hash}); if(idemClaim.state==='conflict') return fail(409,'idempotency_conflict','Idempotency-Key sama tetapi isi permintaan berbeda'); if(!idemClaim.claimed&&idemClaim.response_body) return new Response(idemClaim.response_body,{status:200,headers:{'content-type':'application/json; charset=utf-8','Idempotent-Replayed':'true','idempotency-replayed':'true'}}); if(!idemClaim.claimed) return fail(409,'idempotency_in_progress','Permintaan dengan Idempotency-Key sama sedang diproses'); }
        try {
          const normalized = normalizePostInput(body);
          Object.assign(body, normalized);
          const wsIds = await accessibleWsIds(env, apiUserId);
          body.media_items = await resolvePostMedia(env, apiUserId, wsIds, url.origin,
            body.media_ids || [], body.media_urls || [], body.media_items || []);
          if (body.media_url && !body.media_items.length) body.media_items = normalizeMediaItems([body.media_url]);
          body.target_media = { ...(body.target_media || {}) };
          for (const [destId, urls] of Object.entries(body.target_media_urls || {})) {
            body.target_media[destId] = await resolvePostMedia(env, apiUserId, wsIds, url.origin, [], urls, body.target_media[destId] || []);
          }
          for (const [destId, ids] of Object.entries(body.target_media_ids || {})) {
            body.target_media[destId] = await resolvePostMedia(env, apiUserId, wsIds, url.origin, ids, [], body.target_media[destId] || []);
          }
          body.thread_parts = body.thread_parts || [];
          body.target_options = body.target_options || {};
          if (!body.media_url && body.media_items.length) body.media_url = body.media_items[0].url;
        } catch (err) { return await idemFail(err.status || 400, err.code || 'invalid_post', err.message); }
        if (!body.text || typeof body.text !== 'string') return await idemFail(400, 'invalid_text', 'text/content wajib diisi');
        if (!Array.isArray(body.destination_ids) || !body.destination_ids.length) return await idemFail(400, 'invalid_destinations', 'destination_ids wajib berisi minimal satu tujuan');
        body.destination_ids = [...new Set(body.destination_ids.map(String))];
        if (body.destination_ids.length > 50) return await idemFail(400, 'too_many_destinations', 'Maksimal 50 destination per post');
        for (const id of body.destination_ids) {
          const found = await ownedDestination(env, apiUserId, id);
          if (!found) return await idemFail(400, 'unknown_destination', `Destination ${id} tidak ditemukan`);
        }
        if (body.expires_at && Number.isNaN(Date.parse(body.expires_at))) return await idemFail(400, 'invalid_expires_at', 'expires_at harus tanggal ISO');
        if (body.scheduled_at && body.scheduled_at !== 'queue' && Number.isNaN(Date.parse(body.scheduled_at))) return await idemFail(400, 'invalid_scheduled_at', 'scheduled_at wajib tanggal ISO, mis. 2026-12-30T12:00:00+07:00, atau "queue" untuk slot jam posting berikutnya');
        if (body.scheduled_at && body.scheduled_at !== 'queue' && body.expires_at && Date.parse(body.scheduled_at) > Date.parse(body.expires_at)) return await idemFail(400, 'schedule_after_expiry', 'Jadwal tidak boleh melewati expires_at');
        const destRows = [];
        for (const id of body.destination_ids) destRows.push(await ownedDestination(env, apiUserId, id));
        if (new Set(destRows.map((d) => d.workspace_id || '')).size > 1) {
          return await idemFail(400, 'mixed_workspaces', 'Semua tujuan satu post wajib dari workspace yang sama');
        }
        for (const dest of destRows) {
          if (await isAccountPlanSuspended(env, dest).catch(() => false)) return await idemFail(422, 'account_plan_inactive', 'Akun nonaktif karena batas paket; aktifkan akun ini dulu');
          if (dest.platform === 'tiktok' && (body.scheduled_at || body.queue || body.publish_now)) {
            const opt = body.target_options[dest.id] || {};
            const media = body.target_media[dest.id] || body.media_items;
            const isVideo = opt.media_type === 'video' || media[0]?.type === 'video' || /\.(mp4|mov|webm)(?:\?|$)/i.test(media[0]?.url || '');
            if (opt.music_usage_confirmed !== true || (!opt.privacy_level && (opt.post_mode !== 'MEDIA_UPLOAD' || !isVideo))) {
              return await idemFail(422, 'tiktok_choices_required', 'Pilih privasi TikTok dari creator-info dan setujui Music Usage Confirmation; tidak ada pilihan bawaan');
            }
            if ((opt.brand_content_toggle || opt.brand_organic_toggle) && opt.privacy_level === 'SELF_ONLY') {
              return await idemFail(422, 'tiktok_disclosure_private', 'Konten komersial TikTok tidak boleh SELF_ONLY');
            }
          }
        }
        try { validatePostContentForDestinations({ mediaItems: body.media_items, targetMedia: body.target_media, threadParts: body.thread_parts, targetOptions: body.target_options }, destRows); }
        catch (err) { return await idemFail(err.status || 422, err.code || 'unsupported_post_content', err.message); }
        if (destRows.some(d => d.platform === 'instagram' && !(body.target_media[d.id]?.length || body.media_items.length))) return await idemFail(400, 'instagram_needs_media', 'Instagram butuh media_url foto/video publik, teks saja tidak bisa');
        if (destRows.some(d => d.platform === 'pinterest' && !(body.target_media[d.id]?.length || body.media_items.length))) return await idemFail(400, 'pinterest_needs_media', 'Pinterest butuh media_url gambar publik');
        if (destRows.some(d => d.platform === 'pinterest' && (!d.chat_id || String(d.chat_id).startsWith('account:')))) return await idemFail(400, 'pinterest_board_required', 'Destination Pinterest wajib board, bukan akun tanpa board');
        let postTitle = body.title ? String(body.title).trim() : null;
        let postLink = body.link_url || null;
        let postAlt = body.alt_text ? String(body.alt_text).trim() : null;
        try {
          // Teks efektif per tujuan LinkedIn (varian khusus atau teks
          // utama) ditolak di muka bila >3000, bukan dipotong diam-diam.
          for (const dest of destRows.filter((d) => d.platform === 'linkedin')) {
            const effectiveText = body.caption_variants?.[dest.id] || body.text;
            if (String(effectiveText || '').length > LINKEDIN_TEXT_LIMIT) {
              throw Object.assign(new Error(`Teks LinkedIn maksimal ${LINKEDIN_TEXT_LIMIT} karakter untuk tujuan ${dest.id}; pendekkan atau buat caption khusus`), { code: 'linkedin_text_too_long', status: 400 });
            }
            const opt = body.target_options?.[dest.id] || {};
            if (String(dest.chat_id || '').startsWith('urn:li:organization:') && opt.visibility && opt.visibility !== 'PUBLIC') {
              throw Object.assign(new Error('Post Page LinkedIn hanya visibility PUBLIC'), { code: 'invalid_visibility', status: 400 });
            }
          }
          if (postTitle && destRows.some((d) => d.platform === 'pinterest') && postTitle.length > 100) throw Object.assign(new Error('title maksimal 100 karakter'), {code:'invalid_title',status:400});
          if (postAlt && destRows.some((d) => d.platform === 'pinterest') && postAlt.length > 500) throw Object.assign(new Error('alt_text maksimal 500 karakter'), {code:'invalid_alt_text',status:400});
          if (body.media_url) validateHttpsUrl(body.media_url, 'media_url');
          if (postLink) {
            // Link non-Shopee sah (Pin umum / article LinkedIn). Aturan
            // affiliate Shopee hanya bila link memang Shopee.
            postLink = validateHttpsUrl(postLink, 'link_url').toString();
            if (isShopeeLink(postLink)) {
              postLink = validateShopeeAffiliateUrl(postLink);
              if (destRows.some((d) => d.platform === 'pinterest')) {
                assertNoFalseClaims(postTitle, body.text, postAlt);
                body.text = addAffiliateDisclosure(body.text);
              }
            }
          }
          for (const dest of destRows) {
            const opt = body.target_options?.[dest.id] || {};
            if (opt.link_url && isShopeeLink(opt.link_url) && dest.platform === 'pinterest') {
              assertNoFalseClaims(opt.title || postTitle, body.caption_variants?.[dest.id] || body.text, opt.alt_text || postAlt);
            }
          }
        } catch (e) { return await idemFail(e.status || 400, e.code || 'invalid_post', e.message); }
        await ensurePinterestPostColumns(env); await ensurePostSchema(env);
        try { await reservePostQuota(env, apiUserId, 1); }
        catch (err) { return await idemFail(err.status || 403, err.code || 'quota_exceeded', err.message); }
        const id = crypto.randomUUID();
        try {
          await env.DB.prepare(
            'INSERT INTO posts (id, text, title, media_url, link_url, alt_text, destination_ids, caption_variants, media_items, target_media, thread_parts, target_options, expires_at, status, user_id, workspace_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          ).bind(id, body.text, postTitle, body.media_url || null, postLink, postAlt, JSON.stringify(body.destination_ids), JSON.stringify(body.caption_variants || {}), JSON.stringify(body.media_items || []), JSON.stringify(body.target_media || {}), JSON.stringify(body.thread_parts || []), JSON.stringify(body.target_options || {}), body.expires_at || null, 'draft', apiUserId, destRows[0]?.workspace_id || null, now(), now()).run();
        } catch (e) { await releasePostQuota(env, apiUserId, 1); return await idemFail(500, 'post_create_failed', 'Post gagal disimpan, coba lagi'); }
        let post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
        if (body.queue === true || body.scheduled_at === 'queue') {
          const slot = await nextQueueSlot(env, apiUserId, body.workspace_id || destRows[0]?.workspace_id || 'main');
          post = await schedulePost(env, post, slot.scheduled_at);
        }
        else if (body.scheduled_at) post = await schedulePost(env, post, new Date(body.scheduled_at).toISOString());
        else if (body.publish_now) { post = await schedulePost(env, post, now()); await runDueDeliveries(env); post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first(); }
        const postResponse=publicPost(post); const postStatus=(body.scheduled_at||body.queue)?202:201; if(idemClaim) await completeIdempotency(env,{userId:apiUserId,route:'POST /v1/posts',key:idempotencyKey,responseStatus:postStatus,responseBody:postResponse}).catch(()=>{}); return json(postResponse,postStatus);
      }
      const postMatch = path.match(/^\/v1\/posts\/([^/]+)(\/(schedule|publish-now|cancel|retry|remove))?$/);
      if (postMatch) {
        const post = await ownedPost(env, apiUserId, postMatch[1]);
        if (!post) return fail(404, 'not_found', 'Post tidak ditemukan');
        const action = postMatch[3];
        if (!action && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
          return json({ ...publicPost(post), deliveries: results.map(publicDelivery) });
        }
        if (!action && method === 'PATCH') {
          if (!['draft', 'scheduled', 'failed', 'partially_published'].includes(post.status)) {
            return fail(409, 'post_not_editable', 'Hanya draf, terjadwal, gagal, atau sebagian tayang yang bisa diubah');
          }
          const busy = await env.DB.prepare(
            "SELECT COUNT(*) n FROM deliveries WHERE post_id = ? AND status IN ('sending', 'unknown')",
          ).bind(post.id).first().catch(() => ({ n: 0 }));
          if (Number(busy?.n) > 0) return fail(409, 'post_not_editable', 'Post sedang dikirim atau hasilnya belum pasti; periksa platform dulu');
          try {
            const normalized = normalizePostInput(body);
            const existingIds = JSON.parse(post.destination_ids || '[]').map(String);
            if (normalized.destination_ids && post.status !== 'draft'
                && normalized.destination_ids.some((id) => !existingIds.includes(id))) {
              return fail(400, 'account_not_in_post', 'Akun tidak bisa ditambah ke post yang sudah terjadwal/gagal');
            }
            const wsIds = await accessibleWsIds(env, apiUserId);
            if (normalized.media_ids || normalized.media_urls || normalized.media_items || normalized.media_url !== undefined) {
              normalized.media_items = await resolvePostMedia(env, apiUserId, wsIds, url.origin,
                normalized.media_ids || [], normalized.media_urls || [], normalized.media_items || []);
              if (normalized.media_url && !normalized.media_items.length) normalized.media_items = normalizeMediaItems([normalized.media_url]);
              normalized.media_url = normalized.media_items[0]?.url || null;
            }
            if (normalized.target_media || normalized.target_media_urls || normalized.target_media_ids) {
              normalized.target_media = { ...(normalized.target_media || {}) };
              for (const [destId, urls] of Object.entries(normalized.target_media_urls || {})) {
                normalized.target_media[destId] = await resolvePostMedia(env, apiUserId, wsIds, url.origin, [], urls, normalized.target_media[destId] || []);
              }
              for (const [destId, ids] of Object.entries(normalized.target_media_ids || {})) {
                normalized.target_media[destId] = await resolvePostMedia(env, apiUserId, wsIds, url.origin, ids, [], normalized.target_media[destId] || []);
              }
            }
            Object.assign(body, normalized);
            if (normalized.caption_variants) {
              body.caption_variants = { ...JSON.parse(post.caption_variants || '{}'), ...normalized.caption_variants };
            }
          } catch (err) { return fail(err.status || 400, err.code || 'invalid_post', err.message); }
          const fields = {};
          if ('text' in body) {
            if (!body.text || typeof body.text !== 'string') return fail(400, 'invalid_text', 'text/content wajib teks tidak kosong');
            fields.text = body.text;
          }
          await ensurePinterestPostColumns(env);
          if ('title' in body) { if (body.title && String(body.title).length > 100) return fail(400, 'invalid_title', 'title maksimal 100 karakter'); fields.title = body.title ? String(body.title).trim() : null; }
          if ('media_url' in body) { try { if (body.media_url) validateHttpsUrl(body.media_url, 'media_url'); } catch(e) { return fail(400, e.code || 'invalid_media_url', e.message); } fields.media_url = body.media_url; }
          if ('link_url' in body) { try { fields.link_url = body.link_url ? validateHttpsUrl(body.link_url, 'link_url').toString() : null; } catch(e) { return fail(400, e.code || 'invalid_link_url', e.message); } }
          if ('alt_text' in body) { if (body.alt_text && String(body.alt_text).length > 500) return fail(400, 'invalid_alt_text', 'alt_text maksimal 500 karakter'); fields.alt_text = body.alt_text ? String(body.alt_text).trim() : null; }
          if ('destination_ids' in body) {
            if (!Array.isArray(body.destination_ids) || !body.destination_ids.length) return fail(400, 'invalid_destinations', 'destination_ids wajib berisi minimal satu tujuan');
            body.destination_ids = [...new Set(body.destination_ids.map(String))];
            if (body.destination_ids.length > 50) return fail(400, 'too_many_destinations', 'Maksimal 50 destination per post');
            for (const destId of body.destination_ids) {
              if (!(await ownedDestination(env, apiUserId, destId))) return fail(400, 'unknown_destination', `Destination ${destId} tidak ditemukan`);
            }
            fields.destination_ids = JSON.stringify(body.destination_ids);
          }
          if ('caption_variants' in body) fields.caption_variants = JSON.stringify(body.caption_variants);
          await ensurePostSchema(env);
          const existingContent = storedPostContent(post);
          const nextContent = {
            mediaItems: body.media_items ?? existingContent.media_items,
            targetMedia: body.target_media ?? existingContent.target_media,
            threadParts: body.thread_parts ?? existingContent.thread_parts,
            targetOptions: body.target_options ?? existingContent.target_options,
          };
          const validationDestIds = body.destination_ids || JSON.parse(post.destination_ids || '[]');
          const validationDests = [];
          for (const destId of validationDestIds) validationDests.push(await ownedDestination(env, apiUserId, destId));
          try { validatePostContentForDestinations(nextContent, validationDests.filter(Boolean)); }
          catch (err) { return fail(err.status || 422, err.code || 'unsupported_post_content', err.message); }
          for (const dest of validationDests.filter((d) => d?.platform === 'linkedin')) {
            const variants = body.caption_variants || JSON.parse(post.caption_variants || '{}');
            const effectiveText = variants[dest.id] || body.text || post.text;
            if (String(effectiveText || '').length > LINKEDIN_TEXT_LIMIT) {
              return fail(400, 'linkedin_text_too_long', `Teks LinkedIn maksimal ${LINKEDIN_TEXT_LIMIT} karakter untuk tujuan ${dest.id}`);
            }
          }
          if ('media_items' in body) fields.media_items = JSON.stringify(body.media_items);
          if ('target_media' in body) fields.target_media = JSON.stringify(body.target_media);
          if ('thread_parts' in body) fields.thread_parts = JSON.stringify(body.thread_parts);
          if ('target_options' in body) fields.target_options = JSON.stringify(body.target_options);
          if ('expires_at' in body) fields.expires_at = body.expires_at;
          if ('scheduled_at' in body && body.scheduled_at) {
            if (post.status === 'partially_published') {
              return fail(400, 'schedule_not_allowed', 'Post sebagian tayang tidak bisa dijadwalkan ulang; kirim ulang yang gagal sekarang');
            }
            if (Number.isNaN(Date.parse(body.scheduled_at)) || Date.parse(body.scheduled_at) <= Date.now()) {
              return fail(400, 'invalid_scheduled_at', 'scheduled_at wajib tanggal ISO di masa depan');
            }
          }
          const keys = Object.keys(fields);
          if (keys.length) {
            const updated = await env.DB.prepare(`UPDATE posts SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND status IN ('draft', 'scheduled', 'failed', 'partially_published') AND updated_at IS ?`)
              .bind(...keys.map((k) => fields[k]), now(), post.id, post.updated_at ?? null).run();
            if ((updated?.meta?.changes ?? 0) !== 1) return fail(409, 'post_conflict', 'Post sudah berubah. Muat ulang.');
          }
          let fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          if (body.scheduled_at) {
            fresh = await schedulePost(env, fresh, new Date(body.scheduled_at).toISOString());
          } else if (['failed', 'partially_published'].includes(post.status)) {
            // Seperti Tebar: edit post gagal mengirim ulang akun yang gagal.
            // schedulePost hanya menghidupkan delivery gagal/manual/terjadwal,
            // tidak menyentuh published/unknown/sending.
            fresh = await schedulePost(env, fresh, now());
            await runDueDeliveries(env);
            fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          } else if (post.status === 'scheduled' && fields.destination_ids) {
            fresh = await schedulePost(env, fresh, fresh.scheduled_at || now());
          }
          return json(publicPost(fresh));
        }
        if (!action && method === 'DELETE' && url.searchParams.get('account_ids')) {
          // Bentuk Tebar: batalkan hanya akun terpilih, akun lain tetap jalan.
          const accountIds = [...new Set(url.searchParams.get('account_ids').split(',').map((v) => v.trim()).filter(Boolean))];
          const existingIds = JSON.parse(post.destination_ids || '[]').map(String);
          if (!accountIds.length || accountIds.some((id) => !existingIds.includes(id))) {
            return fail(400, 'account_not_in_post', 'account_ids wajib akun yang ada di post ini');
          }
          if (!['draft', 'scheduled'].includes(post.status)) {
            return fail(409, 'post_not_cancellable', 'Hanya draf atau post terjadwal yang bisa dibatalkan per akun');
          }
          const ph = accountIds.map(() => '?').join(',');
          const sending = await env.DB.prepare(
            `SELECT COUNT(*) n FROM deliveries WHERE post_id = ? AND destination_id IN (${ph}) AND status = 'sending'`,
          ).bind(post.id, ...accountIds).first().catch(() => ({ n: 0 }));
          if (Number(sending?.n) > 0) return fail(409, 'post_sending', 'Akun terpilih sedang dikirim; tunggu hasilnya pasti');
          await env.DB.batch([
            env.DB.prepare(
              `UPDATE deliveries SET status = 'cancelled', claim_token = NULL, claim_expires_at = NULL, updated_at = ?
                WHERE post_id = ? AND destination_id IN (${ph})
                  AND status IN ('scheduled', 'retry_wait', 'action_required')`,
            ).bind(now(), post.id, ...accountIds),
            env.DB.prepare(
              `UPDATE posts SET status = 'cancelled', updated_at = ? WHERE id = ?
                 AND NOT EXISTS (SELECT 1 FROM deliveries WHERE post_id = ?
                   AND status IN ('scheduled', 'retry_wait', 'sending', 'action_required', 'unknown'))`,
            ).bind(now(), post.id, post.id),
          ]);
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
        if (!action && method === 'DELETE') {
          // Semantik Tebar cancelPost: DELETE membatalkan draf/terjadwal,
          // bukan menghapus riwayat. Post selesai dihapus lewat /remove.
          if (!['draft', 'scheduled'].includes(post.status)) {
            return fail(409, 'post_not_cancellable',
              'DELETE hanya membatalkan draf/post terjadwal; post selesai dihapus dari riwayat lewat POST /v1/posts/{id}/remove');
          }
          const sending = await env.DB.prepare("SELECT COUNT(*) n FROM deliveries WHERE post_id=? AND status='sending'").bind(post.id).first().catch(()=>({n:0}));
          if (Number(sending?.n) > 0) return fail(409, 'post_sending', 'Post sedang dikirim dan belum bisa dibatalkan. Tunggu hasilnya pasti dulu.');
          const cancelBatch = await env.DB.batch([
            env.DB.prepare("UPDATE deliveries SET status = 'cancelled', claim_token = NULL, claim_expires_at = NULL, updated_at = ? WHERE post_id = ? AND status IN ('scheduled', 'retry_wait', 'action_required') AND NOT EXISTS (SELECT 1 FROM deliveries d2 WHERE d2.post_id = ? AND d2.status = 'sending')")
              .bind(now(), post.id, post.id),
            env.DB.prepare("UPDATE posts SET status = 'cancelled', updated_at = ? WHERE id = ? AND status IN ('draft', 'scheduled') AND NOT EXISTS (SELECT 1 FROM deliveries WHERE post_id = ? AND status = 'sending')").bind(now(), post.id, post.id),
          ]);
          if ((cancelBatch?.[1]?.meta?.changes ?? 0) !== 1) return fail(409, 'post_not_cancellable', 'Status post sudah berubah atau sedang dikirim.');
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
        if (action === 'schedule' && method === 'POST') {
          let when = body.scheduled_at;
          if (body.queue === true || when === 'queue') {
            try { when = (await nextQueueSlot(env, apiUserId, body.workspace_id || post.workspace_id || 'main')).scheduled_at; }
            catch (err) { return fail(err.status || 400, err.code || 'queue_failed', err.message); }
          }
          if (!when || Number.isNaN(Date.parse(when))) return fail(400, 'invalid_scheduled_at', 'scheduled_at wajib tanggal ISO, mis. 2026-12-30T12:00:00+07:00, atau queue:true untuk slot jam posting berikutnya');
          if (post.expires_at && Date.parse(when) > Date.parse(post.expires_at)) return fail(400, 'schedule_after_expiry', 'Jadwal tidak boleh melewati expires_at');
          try {
            const scheduled = await schedulePost(env, post, new Date(when).toISOString());
            return json(publicPost(scheduled), 202);
          } catch (err) { return fail(err.status || 400, err.code || 'schedule_failed', err.message); }
        }
        if (action === 'publish-now' && method === 'POST') {
          try { await schedulePost(env, post, now()); }
          catch (err) { return fail(err.status || 400, err.code || 'schedule_failed', err.message); }
          await runDueDeliveries(env);
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
          return json({ ...publicPost(fresh), deliveries: results.map(publicDelivery) });
        }
        if (action === 'retry' && method === 'POST') {
          const { results: deliveries } = await env.DB.prepare(
            'SELECT * FROM deliveries WHERE post_id = ?',
          ).bind(post.id).all();
          if ((deliveries || []).some((d) => ['sending', 'unknown'].includes(d.status))) {
            return fail(409, 'post_not_retryable', 'Ada delivery sedang dikirim atau hasilnya belum pasti; periksa platform dulu agar tidak dobel');
          }
          const retryable = (deliveries || []).filter(
            (d) => ['failed', 'needs_reauth', 'action_required'].includes(d.status),
          );
          if (!retryable.length) {
            return fail(409, 'post_not_retryable', 'Tidak ada target gagal yang aman dicoba lagi');
          }
          await schedulePost(env, post, now());
          await runDueDeliveries(env);
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          const { results } = await env.DB.prepare('SELECT * FROM deliveries WHERE post_id = ?').bind(post.id).all();
          return json({ ...publicPost(fresh), deliveries: results.map(publicDelivery) });
        }
        if (action === 'remove' && method === 'POST') {
          if (!REMOVABLE_POST_STATUSES.includes(post.status)) {
            return fail(409, 'post_not_removable', 'Hanya post selesai yang bisa dihapus dari riwayat');
          }
          const busy = await env.DB.prepare(
            "SELECT COUNT(*) n FROM deliveries WHERE post_id = ? AND status IN ('sending', 'unknown', 'scheduled', 'retry_wait')",
          ).bind(post.id).first().catch(() => ({ n: 0 }));
          if (Number(busy?.n) > 0) return fail(409, 'post_not_removable', 'Post masih punya delivery aktif atau belum pasti');
          const removed = await env.DB.batch([
            env.DB.prepare('DELETE FROM deliveries WHERE post_id = ?').bind(post.id),
            env.DB.prepare(
              `DELETE FROM posts WHERE id = ? AND status IN (${REMOVABLE_POST_STATUSES.map(() => '?').join(',')})`,
            ).bind(post.id, ...REMOVABLE_POST_STATUSES),
          ]);
          if ((removed?.[1]?.meta?.changes ?? 0) !== 1) {
            return fail(409, 'post_not_removable', 'Status post sudah berubah');
          }
          return new Response(null, { status: 204 });
        }
        if (action === 'cancel' && method === 'POST') {
          if (!['draft', 'scheduled', 'action_required', 'partially_published'].includes(post.status)) {
            return fail(409, 'post_not_cancellable', 'Post yang sudah tayang, gagal, atau dibatalkan tidak bisa dibatalkan lagi.');
          }
          const sending = await env.DB.prepare("SELECT COUNT(*) n FROM deliveries WHERE post_id=? AND status='sending'").bind(post.id).first().catch(()=>({n:0}));
          if (Number(sending?.n) > 0) return fail(409, 'post_sending', 'Post sedang dikirim dan belum bisa dibatalkan. Tunggu hasilnya pasti dulu.');
          const cancelBatch = await env.DB.batch([
            env.DB.prepare("UPDATE deliveries SET status = 'cancelled', claim_token = NULL, claim_expires_at = NULL, updated_at = ? WHERE post_id = ? AND status IN ('scheduled', 'retry_wait', 'action_required') AND NOT EXISTS (SELECT 1 FROM deliveries d2 WHERE d2.post_id = ? AND d2.status = 'sending')")
              .bind(now(), post.id, post.id),
            env.DB.prepare("UPDATE posts SET status = 'cancelled', updated_at = ? WHERE id = ? AND status IN ('draft', 'scheduled', 'action_required', 'partially_published') AND NOT EXISTS (SELECT 1 FROM deliveries WHERE post_id = ? AND status = 'sending')").bind(now(), post.id, post.id),
          ]);
          if ((cancelBatch?.[1]?.meta?.changes ?? 0) !== 1) return fail(409, 'post_not_cancellable', 'Status post sudah berubah atau sedang dikirim.');
          const fresh = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(post.id).first();
          return json(publicPost(fresh));
        }
      }

      if (path === '/v1/deliveries' && method === 'GET') {
        const postId = url.searchParams.get('post_id');
        const status = url.searchParams.get('status');
        const platform = url.searchParams.get('platform');
        const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 50, 1), 100);
        const offset = Math.min(Math.max(Number(url.searchParams.get('offset')) || 0, 0), 10000);
        const ws = await accessibleWsIds(env, apiUserId); const ph = ws.map(() => '?').join(',') || "''";
        let query = `SELECT deliveries.*,destinations.platform FROM deliveries JOIN posts ON posts.id = deliveries.post_id
          LEFT JOIN destinations ON destinations.id=deliveries.destination_id
          WHERE ((posts.workspace_id IS NULL AND posts.user_id = ?) OR posts.workspace_id IN (${ph}))`;
        const binds = [apiUserId, ...ws];
        if (postId) { query += ' AND deliveries.post_id = ?'; binds.push(postId); }
        if (status) { query += ' AND deliveries.status = ?'; binds.push(status); }
        if (platform) { query += ' AND destinations.platform = ?'; binds.push(platform); }
        query += ' ORDER BY deliveries.created_at DESC,deliveries.id DESC LIMIT ? OFFSET ?';
        const { results } = await env.DB.prepare(query).bind(...binds, limit + 1, offset).all();
        const page = results.slice(0, limit);
        return json({ data: page.map((row) => ({ ...publicDelivery(row), platform: row.platform || null })),
          limit, offset, next_offset: results.length > limit ? offset + limit : null });
      }
      const deliveryMatch = path.match(/^\/v1\/deliveries\/([^/]+)\/(retry|mark-done)$/);
      if (deliveryMatch && method === 'POST') {
        const delivery = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(deliveryMatch[1]).first();
        if (!delivery || !(await ownedPost(env, apiUserId, delivery.post_id))) return fail(404, 'not_found', 'Delivery tidak ditemukan');
        if (deliveryMatch[2] === 'mark-done') {
          if (delivery.status !== 'action_required') return fail(409, 'not_action_required', 'Hanya delivery manual yang menunggu tindakan yang bisa ditandai selesai');
          const marked = await env.DB.prepare("UPDATE deliveries SET status = 'published', published_at = ?, reported_manually = 1, updated_at = ? WHERE id = ? AND status = 'action_required'")
            .bind(now(), now(), delivery.id).run();
          if ((marked?.meta?.changes ?? 0) !== 1) return fail(409, 'not_action_required', 'Status delivery sudah berubah');
          await refreshPostStatus(env, delivery.post_id);
          const fresh = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(delivery.id).first();
          return json(publicDelivery(fresh));
        }
        if (!['failed', 'needs_reauth', 'action_required'].includes(delivery.status)) {
          return fail(409, 'not_retryable', 'Hanya delivery gagal yang aman dicoba lagi; status unknown harus dicek manual dulu agar tidak dobel');
        }
        const retried = await env.DB.prepare("UPDATE deliveries SET status = 'scheduled', scheduled_at = ?, attempts = CASE WHEN COALESCE(attempts,0)>=? THEN ?-1 ELSE COALESCE(attempts,0) END, error = NULL, next_attempt_at = NULL, claim_token = NULL, claim_expires_at = NULL, provider_message_id = NULL, provider_status = NULL, provider_post_id = NULL, provider_checked_at = NULL, published_at = NULL, updated_at = ? WHERE id = ? AND status IN ('failed', 'needs_reauth', 'action_required')")
          .bind(now(), MAX_RETRIES, MAX_RETRIES, now(), delivery.id).run();
        if ((retried?.meta?.changes ?? 0) !== 1) return fail(409, 'not_retryable', 'Status delivery sudah berubah');
        await runDueDeliveries(env);
        const fresh = await env.DB.prepare('SELECT * FROM deliveries WHERE id = ?').bind(delivery.id).first();
        return json(publicDelivery(fresh));
      }

      const accQuota = path.match(/^\/v1\/accounts\/([^/]+)\/quota$/);
      if (accQuota && method === 'GET') {
        const qDest = accQuota[1] === 'facebook' ? null : await ownedDestination(env, apiUserId, accQuota[1]);
        if (accQuota[1] !== 'facebook' && !qDest) return fail(404, 'not_found', 'Akun tidak ditemukan untuk user ini');
        if (qDest && qDest.platform === 'youtube') return handleRequest(new Request(url.origin + '/v1/youtube/quota?destination_id=' + encodeURIComponent(qDest.id), { headers: { authorization: request.headers.get('authorization') || '' } }), env);
        if (qDest && (qDest.platform === 'threads' || qDest.platform === 'instagram')) return handleRequest(new Request(url.origin + '/v1/' + qDest.platform + '/quota?destination_id=' + encodeURIComponent(qDest.id), { headers: { authorization: request.headers.get('authorization') || '' } }), env);
        if (qDest && qDest.platform === 'tiktok') {
          try {
            const token = await connectionToken(env, 'tiktok', { connectionId: qDest.connection_id, ownerUserId: apiUserId, destination: qDest });
            if (!token) return fail(401, 'needs_reauth', 'TikTok belum terhubung atau token kedaluwarsa');
            const start = new Date(); start.setUTCHours(0,0,0,0);
            const local = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM deliveries
              WHERE destination_id=? AND created_at>=? GROUP BY status`).bind(qDest.id, start.toISOString()).all().catch(() => ({ results: [] }));
            return json({ destination_id: qDest.id, platform: 'tiktok',
              data: await tiktokPublishingLimit(token, env),
              local_today_utc: Object.fromEntries((local.results || []).map((r) => [r.status, Number(r.n)])),
              local_note: 'Hitungan lokal BeresKonten hari ini UTC; bukan sisa kuota TikTok.' });
          } catch (err) { return fail(err.status || 502, err.code || 'tiktok_failed', err.message); }
        }
        if (qDest && qDest.platform === 'x') {
          try { return json(await xQuota(env, qDest, apiUserId)); }
          catch (err) { return fail(err.status || 502, err.code || 'x_failed', err.message); }
        }
        if (qDest && qDest.platform === 'telegram') {
          return json({ destination_id: qDest.id, platform: 'telegram', quota_available: false,
            note: 'Telegram Bot API tidak menyediakan kuota/sisa kirim; batas laju kira-kira 1 pesan/detik per chat dan 429 membawa retry_after.' });
        }
        if (qDest && qDest.platform === 'discord') {
          return json({ destination_id: qDest.id, platform: 'discord', quota_available: false,
            note: 'Discord tidak menyediakan API sisa kuota posting; rate limit per route dikembalikan sebagai 429 dengan retry_after.' });
        }
        if (qDest && qDest.platform !== 'facebook') return fail(422, 'platform_not_supported', `Kuota ${qDest.platform} tidak disediakan API resmi yang terhubung`);
        try {
          const { destination, pageId, token } = await facebookContext(env, accQuota[1] === 'facebook' ? null : accQuota[1], apiUserId);
          const res = await fetch(`https://graph.facebook.com/v21.0/${graphId(pageId)}?fields=id,name`, { headers: { authorization: `Bearer ${token}` } });
          const parse = (h) => { try { return h ? JSON.parse(h) : null; } catch (e) { return h; } };
          return json({ destination_id: destination.id, platform: 'facebook', page_id: pageId,
            app_usage: parse(res.headers.get('x-app-usage')),
            business_use_case_usage: parse(res.headers.get('x-business-use-case-usage')),
            note: 'Angka persen dari batas Meta. app_usage untuk batas aplikasi, business_use_case_usage untuk batas per halaman.' });
        } catch (err) { return fail(err.status || (err.code === 'needs_reauth' ? 401 : 502), err.code || 'failed', err.message); }
      }
      return fail(404, 'not_found', 'Endpoint tidak ditemukan');
    } catch (err) {
      await recordError(env,{message:'Kesalahan pemrosesan permintaan',code:/^[a-z][a-z0-9_]{0,63}$/.test(String(err.code||'').toLowerCase())?String(err.code).toLowerCase():'internal_error',route:normalizeRoute(path),method,status:500}).catch(()=>{});
      return fail(500, 'internal_error', 'Terjadi kesalahan di server. Coba lagi nanti.');
    }
}

async function handleRequest(request, env) {
  const preflight = corsPreflight(request, env);
  if (preflight) return withSecurityHeaders(request, preflight, env);
  const limited = await enforceRequestBodyLimit(request);
  if (limited.response) return withSecurityHeaders(request, limited.response, env);
  const url = new URL(request.url);
  const provider = url.pathname.match(/^\/auth\/([^/]+)\/callback\/?$/)?.[1];
  const cookie = callbackCookies.get(provider);
  if (!cookie) return withSecurityHeaders(request, await handleRequestInner(limited.request, env), env);
  // Check before looking up or consuming an attempt. Do not clear another tab's valid state on a mismatch.
  if (request.method !== 'GET' || url.searchParams.getAll('state').length !== 1 ||
      !oauthStateOk(request, cookie, url)) {
    const ctx = await connectContext(env, request, url, provider).catch(() => null);
    if (ctx && !ctx.invalid) await failConnectAttempt(env, ctx);
    return withSecurityHeaders(request, callbackFailure(400, callbackStateReason(request, cookie, url)), env);
  }
  const result = await handleRequestInner(limited.request, env).catch(() => callbackFailure(502, 'server_error'));
  if (result.status >= 500) {
    const ctx = await connectContext(env, request, url, provider).catch(() => null);
    if (ctx && !ctx.invalid) await failConnectAttempt(env, ctx);
  }
  // Halaman kegagalan yang sudah terklasifikasi (mis. token exchange tidak
  // terjangkau, enkripsi belum siap, simpan koneksi gagal) dipertahankan;
  // hanya 5xx tak terklasifikasi yang diganti pesan generik.
  if (provider !== 'tiktok' && provider !== 'google' && !result.headers.has('location')) {
    const location = await failedAgencyRedirect(env,request,url,provider).catch(() => null);
    if (location) {
      const headers = new Headers({ location,'referrer-policy':'no-referrer','cache-control':'private, no-store' });
      headers.append('set-cookie',CONNECT_COOKIE_CLEAR);
      headers.append('set-cookie',oauthStateCookie(cookie,'',0));
      return withSecurityHeaders(request,new Response(null,{status:302,headers}),env);
    }
  }
  const classified = result.headers.get('x-bereskonten-callback-reason');
  const response = withSecurityHeaders(request,
    result.status >= 500 && !classified ? callbackFailure(502, 'server_error') : result, env);
  const path = provider === 'google' ? '/auth/google' : '/';
  if (!response.headers.get('set-cookie')?.includes(cookie+'=')) {
    response.headers.append('set-cookie', `${cookie}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  }
  return response;
}

async function rotateTikTokInsights(env) {
  await ensureTikTokInsightSchema(env.DB);
  return rotateTikTokInsightSnapshots(env, async (row) => {
    const destination = await env.DB.prepare('SELECT * FROM destinations WHERE id=?').bind(row.id).first();
    const token = await connectionToken(env, 'tiktok', { connectionId: destination.connection_id, ownerUserId: row.owner_user_id, destination });
    if (!token) throw new Error('needs_reauth');
    if (Number(destination.plan_suspended) === 1) throw Object.assign(new Error('Akun ditangguhkan paket.'), { code: 'plan_suspended' });
    await saveTikTokInsightSnapshot(env.DB, row.owner_user_id, row.id, await tiktokAudience(token, destination));
  });
}

const observed = withObservability(handleRequest, { recordMode: 'throw' });

export default {
  async scheduled(event, env, ctx) {
    const jobs={deliveries:runDueDeliveries,hooks:dispatchHooks,idempotency:pruneExpiredIdempotency,
      invoices:expireBillingInvoices,tokens:migratePlaintextTokens,logs:pruneErrorLogs,
      poll:pollAutomations,alerts:evaluateOperations,staging:sweepExpiredMediaStaging,insights:rotateTikTokInsights};
    for (const name of dueTasks(event.scheduledTime ?? Date.now())) {
      ctx.waitUntil(monitorTask(name,()=>jobs[name](env),env,{rethrow:name==='deliveries'}));
    }
  },
  async fetch(request, env, ctx) {
    return privateByDefault(request, await observed(request, env, ctx));
  },
};
