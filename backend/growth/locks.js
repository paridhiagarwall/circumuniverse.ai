// Organization IDs never change through the app. This still serializes commands
// for an organization while allowing FK key-share checks from auth audit writes.
export const marketplaceRowLock = "for no key update of o";
