// Provider codes are consumed on the server. Strip them before loading other resources.
export const callbackCleanup = `<script>
if (location.pathname.replace(/\\/$/, '').endsWith('/callback')) {
  history.replaceState(null, '', location.pathname);
}
</script>`;
