// One entry for each advertising channel. Only the marketplace runs inside the product.
// The other channels need an approved developer account, credentials and an owner decision before any code may call them.
const manual = (name, needs) => ({
  name,
  mode: "manual",
  needs,
  start() {
    throw Object.assign(Error(name + " is not connected"), { code: "channel_disabled" });
  },
});
export const channels = {
  marketplace: { name: "CircumUniverse search", mode: "native", needs: [] },
  google: manual("Google Ads", ["Google Ads manager account", "Approved developer token", "OAuth client"]),
  meta: manual("Meta Ads", ["Business portfolio", "Reviewed app with ads permissions", "System user token"]),
  linkedin: manual("LinkedIn Ads", ["Company page and ad account", "Approved Advertising API access"]),
};
