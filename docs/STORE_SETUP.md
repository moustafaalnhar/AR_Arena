# Selling in Google Play and the App Store

Read the first part before creating any account: the country you register in decides whether you can sell, and Google does not let you change it later.

## Selling from Iraq: where things stand (checked 22 December 2026)

**Google Play.** Google's table lists Iraq as supported for developer registration and not supported for merchant registration. An Iraqi account can publish the free game but cannot sell anything in it. Jordan, the UAE and Türkiye are listed for both. ([Google: supported locations](https://support.google.com/googleplay/android-developer/answer/9306917)) Buying is a separate matter: Play purchases by users in Iraq were reported as opened in 2019. ([Android Police](https://www.androidpolice.com/2019/05/03/play-store-purchases-are-now-permitted-in-iraq-bermuda-and-several-island-territories/))

**Apple.** Apple's public pages have no list of supported bank countries. They say only that if your bank cannot be found in App Store Connect, Apple may be unable to pay it. ([Apple: banking information](https://developer.apple.com/help/app-store-connect/reference/banking-information)) A developer in Iraq reported in April 2026 having no supported banking setup and an app rejected for not using In-App Purchase; Apple had not replied. ([Apple forum](https://developer.apple.com/forums/thread/822904)) That is one report, not an official answer. **Ask Apple Developer Support in writing before paying for a membership.**

An Iraqi game studio made the same complaint in October 2026: receiving store payments is hard. ([PocketGamer.biz](https://www.pocketgamer.biz/most-investors-and-publishers-still-dont-see-iraq-as-a-place-where-games-get-made/))

### Realistic legal routes

| Route | How it works | Watch out for |
|---|---|---|
| **1. Launch free now** | Publish with nothing for sale. Google allows this from Iraq. The shop stays closed by itself while no server is configured. | No income. Players and reviews can help with routes 2 and 3. The free launch does not tie you: apps can be transferred later. |
| **2. A publisher sells it** | A company with working merchant accounts publishes the game and pays you a share. Publishers active in the region include [Tamatem](https://tamatem.co/department/publishing-with-tamatem-games/) and [MY.GAMES](https://www.pocketgamer.biz/mygames-extends-publishing-program-to-mena-as-part-of-global-expansion). Neither has been contacted; terms are unknown. | Get in writing: who owns the game and its name, the share, when and how you are paid **in Iraq**, who runs the server and refunds, and how you get the game back. |
| **3. Your own company in a supported country** | A real company there, with its own bank account, D-U-N-S number and accounts at Google and Apple. | Costs, yearly filings, tax in both countries, and the bank's own checks. Google needs the bank account to be in the same country as the payments profile ([Google](https://support.google.com/googleplay/android-developer/answer/7161426)). Apple wants the account to belong to the enrolled person or company ([Apple](https://developer.apple.com/help/app-store-connect/manage-banking-information/enter-banking-information)). |
| **4. A partner or employer that already has a company there** | Their company is the seller of record and you have a contract with it. | The seller's name is shown in the store, and the money, tax and refunds are theirs first. A handshake is not enough. |

Not a route: giving a foreign address, using a friend's identity, or renting an account. Both shops check identity, and the accounts can be closed with the money in them. Also do not assume that a Payoneer or Wise account number solves it: on Apple's forum developers in another unsupported country were told to ask Apple Finance first. ([thread](https://developer.apple.com/forums/thread/852768))

This is a summary of public pages, not legal or tax advice. Talk to a lawyer or accountant who knows Iraq and the country you choose.

### Selling outside the shops

- **Apple:** in-game currency and unlocks must use In-App Purchase, and codes or crypto may not unlock things. Outside the United States shop, buttons or links to other ways of paying are not allowed without a special permission. Items bought on a website may be used in the app only if they are also sold in it. ([Guidelines 3.1.1 and 3.1.3](https://developer.apple.com/app-store/review/guidelines/))
- **Google:** virtual currency and digital items must use Play Billing, and the app may not send players elsewhere to pay, apart from official programs. ([Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738)) Those programs cover players in the [US, UK and EEA](https://android-developers.googleblog.com/2026/06/play-expanded-billing.html), not Iraq, and need enrolment and reporting.
- So Zain Cash, FastPay, bank transfer or codes sold on Facebook cannot unlock LP or items in the shop versions of this game.

## The products

Create exactly these ids in both shops. The game always shows the price the shop returns; the dollar prices are suggestions from `www/js/economy.js`.

| Product id | Price | Google Play | App Store | Gives |
|---|---|---|---|---|
| `lp_1800` | 3.00 | One-time product | Consumable | 1,800 LP |
| `lp_3300` | 5.00 | One-time product | Consumable | 3,300 LP |
| `lp_7500` | 10.00 | One-time product | Consumable | 7,500 LP |
| `lp_16000` | 20.00 | One-time product | Consumable | 16,000 LP |
| `lp_45000` | 50.00 | One-time product | Consumable | 45,000 LP |
| `bundle_rifle` | 4.00 | One-time product | Non-Consumable | Assault rifle, Desert skin, 500 LP |
| `bundle_smg` | 3.00 | One-time product | Non-Consumable | SMG, Arctic skin, 1,500 LP |
| `bundle_heavy` | 10.00 | One-time product | Non-Consumable | Shotgun, LMG, Crimson skin, 1,000 LP |
| `bundle_sniper` | 8.00 | One-time product | Non-Consumable | Sniper, Carbon skin, 1,000 LP |
| `season_pass` | 5.00 | One-time product | Consumable | Second row of rewards for the season that is running: 2 skins, up to 2,640 LP |
| `gun_smg` | 3.00 | One-time product | Non-Consumable | Lightning |
| `skin_arcade` | 3.00 | One-time product | Non-Consumable | Arcade skin |
| `set_smg` | 5.00 | One-time product | Non-Consumable | Lightning and Arcade skin |
| `gun_magnum` | 3.00 | One-time product | Non-Consumable | Wolf |
| `skin_gold` | 5.00 | One-time product | Non-Consumable | Gold skin |
| `set_magnum` | 6.00 | One-time product | Non-Consumable | Wolf and Gold skin |
| `gun_blaster` | 3.00 | One-time product | Non-Consumable | Asteroid |
| `skin_galaxy` | 5.00 | One-time product | Non-Consumable | Galaxy skin |
| `set_blaster` | 6.00 | One-time product | Non-Consumable | Asteroid and Galaxy skin |
| `gun_rifle` | 4.00 | One-time product | Non-Consumable | Thunder |
| `skin_leopard` | 3.00 | One-time product | Non-Consumable | Leopard skin |
| `set_rifle` | 6.00 | One-time product | Non-Consumable | Thunder and Leopard skin |
| `gun_shotgun` | 5.00 | One-time product | Non-Consumable | Lion |
| `skin_sadu` | 3.00 | One-time product | Non-Consumable | Sadu skin |
| `set_shotgun` | 6.00 | One-time product | Non-Consumable | Lion and Sadu skin |
| `gun_zap` | 6.00 | One-time product | Non-Consumable | Thunderbolt |
| `skin_thunder` | 5.00 | One-time product | Non-Consumable | Storm skin |
| `set_zap` | 9.00 | One-time product | Non-Consumable | Thunderbolt and Storm skin |
| `gun_dmr` | 7.00 | One-time product | Non-Consumable | Tiger |
| `skin_mecha` | 3.00 | One-time product | Non-Consumable | Mecha skin |
| `set_dmr` | 8.00 | One-time product | Non-Consumable | Tiger and Mecha skin |
| `gun_lmg` | 8.00 | One-time product | Non-Consumable | Mountain |
| `skin_koi` | 3.00 | One-time product | Non-Consumable | Koi skin |
| `set_lmg` | 9.00 | One-time product | Non-Consumable | Mountain and Koi skin |
| `gun_frost` | 8.00 | One-time product | Non-Consumable | Ice |
| `skin_porcelain` | 3.00 | One-time product | Non-Consumable | Porcelain skin |
| `set_frost` | 9.00 | One-time product | Non-Consumable | Ice and Porcelain skin |
| `gun_crossbow` | 9.00 | One-time product | Non-Consumable | Arrow |
| `skin_peacock` | 3.00 | One-time product | Non-Consumable | Peacock skin |
| `set_crossbow` | 10.00 | One-time product | Non-Consumable | Arrow and Peacock skin |
| `gun_sniper` | 10.00 | One-time product | Non-Consumable | Falcon |
| `skin_ocean` | 3.00 | One-time product | Non-Consumable | Ocean skin |
| `set_sniper` | 11.00 | One-time product | Non-Consumable | Falcon and Ocean skin |
| `gun_launcher` | 12.00 | One-time product | Non-Consumable | Volcano |
| `skin_dragon` | 5.00 | One-time product | Non-Consumable | Dragon skin |
| `set_launcher` | 14.00 | One-time product | Non-Consumable | Volcano and Dragon skin |
| `gun_minigun` | 14.00 | One-time product | Non-Consumable | Cyclone |
| `skin_stained` | 5.00 | One-time product | Non-Consumable | Stained glass skin |
| `set_minigun` | 15.00 | One-time product | Non-Consumable | Cyclone and Stained glass skin |
| `gun_rail` | 16.00 | One-time product | Non-Consumable | Mars |
| `skin_holo` | 5.00 | One-time product | Non-Consumable | Hologram skin |
| `set_rail` | 17.00 | One-time product | Non-Consumable | Mars and Hologram skin |
| `gun_cobra` | 6.00 | One-time product | Non-Consumable | Cobra |
| `skin_snake` | 3.00 | One-time product | Non-Consumable | Snake skin |
| `set_cobra` | 7.00 | One-time product | Non-Consumable | Cobra and Snake skin |
| `gun_viper` | 7.00 | One-time product | Non-Consumable | Viper |
| `skin_venom` | 5.00 | One-time product | Non-Consumable | Venom skin |
| `set_viper` | 10.00 | One-time product | Non-Consumable | Viper and Venom skin |
| `gun_sandstorm` | 7.00 | One-time product | Non-Consumable | Sandstorm |
| `skin_oasis` | 3.00 | One-time product | Non-Consumable | Oasis skin |
| `set_sandstorm` | 8.00 | One-time product | Non-Consumable | Sandstorm and Oasis skin |
| `gun_ghost` | 9.00 | One-time product | Non-Consumable | Ghost |
| `skin_lantern` | 3.00 | One-time product | Non-Consumable | Lanterns skin |
| `set_ghost` | 10.00 | One-time product | Non-Consumable | Ghost and Lanterns skin |
| `gun_avalanche` | 11.00 | One-time product | Non-Consumable | Avalanche |
| `skin_crystal` | 5.00 | One-time product | Non-Consumable | Amethyst skin |
| `set_avalanche` | 13.00 | One-time product | Non-Consumable | Avalanche and Amethyst skin |
| `gun_owl` | 13.00 | One-time product | Non-Consumable | Owl |
| `skin_butterfly` | 5.00 | One-time product | Non-Consumable | Butterflies skin |
| `set_owl` | 14.00 | One-time product | Non-Consumable | Owl and Butterflies skin |
| `gun_eclipse` | 18.00 | One-time product | Non-Consumable | Eclipse |
| `skin_solar` | 5.00 | One-time product | Non-Consumable | Solar eclipse skin |
| `set_eclipse` | 19.00 | One-time product | Non-Consumable | Eclipse and Solar eclipse skin |
| `gun_sword` | 20.00 | One-time product | Non-Consumable | Damascus sword |
| `skin_sultan` | 5.00 | One-time product | Non-Consumable | Sultan skin |
| `set_sword` | 21.00 | One-time product | Non-Consumable | Damascus sword and Sultan skin |
| `gun_katana` | 16.00 | One-time product | Non-Consumable | Katana |
| `skin_sakura` | 5.00 | One-time product | Non-Consumable | Cherry blossom skin |
| `set_katana` | 17.00 | One-time product | Non-Consumable | Katana and Cherry blossom skin |
| `skins_epic` | 5.00 | One-time product | Non-Consumable | Mosaic, Babil and Damascus skins |

Google has one type for all of them; the server consumes the LP packs so they can be bought again. Check the Apple type twice before saving: a wrong one breaks buying again or restoring. Leave multi-quantity (Google) and Family Sharing (Apple) off. There are no random boxes, so no odds have to be published.

## Google Play

Needs an account in a country with merchant registration, see above.

1. Create the payments profile and add the bank account.
2. Upload a **signed release bundle (AAB)** to the internal test track. Products can be created only after a build with the billing library is there. The current GitHub workflow makes only a debug APK, so a release build with your own signing key must be added first.
3. Monetize with Play > Products > One-time products: create the ten products, set prices and activate them. Ids can never be reused.
4. Google Cloud: create a project, enable **Google Play Developer API**, create a service account and a JSON key. The key is a password: never in the repository, a chat or an e-mail.
5. Play Console > Users and permissions: invite the service account's address with *View financial data, orders and cancellation survey responses* and *Manage orders and subscriptions*.
6. Refund messages. In Google Cloud create a Pub/Sub topic and give `google-play-developer-notifications@system.gserviceaccount.com` the role *Pub/Sub Publisher*. Add a **push** subscription to `https://<server>/v1/webhooks/google` with authentication on, and choose a service account and an audience. In Play Console > Monetization setup, enter the topic, choose *Subscriptions, voided purchases, and all one-time products*, and send a test.
7. Server: `GOOGLE_SERVICE_ACCOUNT_FILE`, `GOOGLE_PUSH_AUDIENCE`, `GOOGLE_PUSH_EMAIL`.
8. Test: add yourself under License testing, set `ALLOW_SANDBOX=1`, install from the test track, and buy. Testers are not charged. Try buying, buying again, cancelling, and a refund from the order list.

## App Store

1. Join the Apple Developer Program. In App Store Connect > Business, the Account Holder signs the **Paid Apps Agreement** and fills in bank and tax details. Without it the shop returns no products, not even for tests.
2. Create the app with bundle id `com.ararena.game`. Its numeric **Apple ID** (App information) is `APPLE_APP_ID`.
3. In-App Purchases: create the ten products with the types above, a name, a description, a price and a review picture. The first consumable and the first non-consumable must be sent for review together with a new app version.
4. App information > App Store Server Notifications: Production and Sandbox URL `https://<server>/v1/webhooks/apple`, **Version 2**.
5. Server: `APPLE_APP_ID`. No Apple key is needed, because receipts are signed.
6. Test with a Sandbox Apple Account or TestFlight, with `ALLOW_SANDBOX=1`. TestFlight purchases always cost nothing.

## ALLOW_SANDBOX and the public launch

With `ALLOW_SANDBOX=1` anyone in your TestFlight or license tester list gets LP for nothing, on the same server as real players. Best: a second server with its own database for testing, and test builds that point to it. Reviewers may also buy with a test account in the version you submit. If their purchases are refused the app can be rejected, so switch it on for the server that version uses while a review is running, keep the tester lists short, and switch it off afterwards. Test purchases are marked `Sandbox` or `Test` in the `purchases` table.

## Before you sell

- The server is online, backed up, and its address is in `www/js/config.js`.
- One real purchase and one real refund on each system have been checked from start to end. Nothing in this repository has been tried against the real shops yet.
- There is a privacy policy page, a support address, and the shop data forms are filled in: anonymous account id, play statistics, purchase history.
- Players can keep their account: the recovery code works at once; Google and Apple sign-in need the settings in BACKEND.md. On iPhone the game shows Google only when Apple is set up too.
- `docs/PRIVACY.md` is a draft for the privacy policy. Have it checked, above all if children play: Google Play's Families rules and Apple's Kids category add requirements, and many countries ask for a parent's consent.
- Account deletion is in the game. Google Play also asks for a web page where people can request it.

## Wayl: payments in Iraqi dinars
For the Android version from our own website and for the browser game. Copies from Google Play and all iPhone copies never offer it, because those stores only allow their own payment. The price is `usd` × 1,500 dinars (`IQD` in `economy.js`).

How it works: the player taps a price, the game server creates an order at Wayl and gets a payment page, the player pays there, and the server asks Wayl itself whether the money arrived before it gives anything. Wayl's message is only a hint; when it gets lost, the server asks again every three minutes. Nothing has to be entered in Wayl's product list.

On the server, as root: `ararena-pay` (asks for the key, test payments for one named player), `ararena-pay live` (real payments; test purchases are taken back), `ararena-pay off`, `ararena-pay list`. The key is only in `/etc/ararena.env`. Never put it in this repository.

Refunds: make them in Wayl. The goods go back within six hours. `pay_nobody` in the log means that someone paid after deleting the account: return that money by hand.
