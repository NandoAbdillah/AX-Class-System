/**
 * Smooth vector chibi overlays for the A10 Avatar Studio.
 *
 * Every overlay renders on the portrait stage `0 0 512 768` with smooth
 * anti-aliased SVG paths (`shape-rendering="geometricPrecision"`), calibrated
 * directly to the measured landmarks of the official chibi PNG renders:
 *   - Head center: x = 256, crown y = 88, chin y = 406
 *   - Eyes (front): left x = 191, right x = 318, y = 310
 *   - Eyes (3/4 female): left x = 150, right x = 262, y = 313
 *   - Ears (front): x = 96 & 416, y = 334
 *   - Collar: y = 414, Torso: y = 416..590, Legs/Shoes: y = 600..727
 */
import type { AvatarConfig, GlassesId, HairStyleId, OutfitId, ViewAngle } from '../types';

export type OverlayId = string;

const OUTLINE = '#3A2824';
const SKIN_FEMALE = '#FDE1CA';
const SKIN_MALE = '#F7DEC4';
const SKIN_SHADE = '#EFC0A0';
const BLUSH = '#F79D8E';
const HAIR_DEFAULT = '#4E3D36';
const NAVY = '#1E3A6E';
const NAVY_DEEP = '#13264D';
const BLUE = '#1D63DC';
const DENIM = '#365E9D';
const DENIM_SHADE = '#254475';
const SKY = '#7CC9FF';
const ORANGE = '#F97316';
const GOLD = '#F59E0B';
const YELLOW = '#FACC15';
const KHAKI = '#CBB99B';
const KHAKI_SHADE = '#AF9C7E';
const SURFACE = '#FFFDF7';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function safeColor(value: string): string {
	return HEX_COLOR.test(value) ? value : HAIR_DEFAULT;
}

function mixHex(hex: string, target: readonly [number, number, number], amount: number): string {
	const raw = safeColor(hex).slice(1);
	const rgb = [0, 2, 4].map((o) => parseInt(raw.slice(o, o + 2), 16));
	const out = rgb.map((c, i) => Math.max(0, Math.min(255, Math.round(c + (target[i] - c) * amount))));
	return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function shade(hex: string, amount: number): string {
	return mixHex(hex, [18, 12, 14], amount);
}

function tint(hex: string, amount: number): string {
	return mixHex(hex, [255, 245, 238], amount);
}

function skinFor(config: AvatarConfig): string {
	return config.gender === 'female' ? SKIN_FEMALE : SKIN_MALE;
}

function is3qView(config: AvatarConfig): boolean {
	return config.viewAngle === 'three-quarter';
}

function sideHairSvg(isFemale: boolean, hairStyle: HairStyleId, hair: string): string {
	const dark = shade(hair, 0.24);
	const hi = tint(hair, 0.24);
	const shine = `<path d="M188 154 Q240 134 298 148" fill="none" stroke="${hi}" stroke-width="9" stroke-linecap="round" opacity="0.5"/>`;
	const sideLock = `<path d="M240 242 Q222 314 236 376 Q262 350 270 282 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>`;

	if (hairStyle === 'spiky') {
		return `
		<path d="M244 96 Q226 44 268 40 Q248 68 266 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<path d="M116 262 C122 148 202 92 292 92 C372 92 426 164 422 258 Q442 276 436 294 Q414 298 404 304 Q422 328 414 344 Q388 352 368 354 Q350 382 326 394 Q296 346 284 252 Q246 268 218 242 Q186 274 156 244 Q134 268 116 262 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		${sideLock}
		${shine}`;
	}

	if (hairStyle === 'side-swept') {
		return `
		<path d="M118 256 C124 148 206 92 294 92 C374 92 422 164 422 268 C422 342 374 396 310 398 C294 352 288 296 284 246 Q216 236 118 256 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M184 232 Q232 286 242 372 Q270 344 274 266 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
		${shine}`;
	}

	if (hairStyle === 'bob') {
		return `
		<path d="M124 262 C124 150 204 92 294 92 C376 92 426 168 426 278 C426 364 384 416 306 420 Q278 398 280 254 Q224 256 124 262 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M240 246 Q216 338 232 414 Q270 406 284 336 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
		${shine}`;
	}

	if (hairStyle === 'ponytail') {
		return `
		<path d="M358 172 Q446 190 452 302 Q450 358 414 384 Q392 356 396 292 Q392 226 350 198 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M388 212 Q420 264 412 346" fill="none" stroke="${dark}" stroke-width="6" stroke-linecap="round" opacity="0.45"/>
		<ellipse cx="364" cy="186" rx="11" ry="15" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="4"/>
		<path d="M124 260 C124 150 204 92 292 92 C368 92 414 162 414 260 C414 336 366 392 308 396 C294 350 286 298 284 252 C246 254 186 246 124 260 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		${sideLock}
		${shine}`;
	}

	if (hairStyle === 'curly') {
		return `
		<path d="M122 256 C124 148 206 92 294 92 C378 92 426 160 424 254 Q444 282 426 312 Q436 346 404 366 Q390 398 352 394 Q326 410 302 392 Q290 344 284 252 Q256 266 230 248 Q204 268 176 248 Q148 268 122 256 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M242 246 Q216 286 232 326 Q216 356 240 378 Q266 356 270 306 Q278 272 268 248 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
		<path d="M376 268 Q396 296 382 328 M352 332 Q370 358 346 378" fill="none" stroke="${dark}" stroke-width="4.5" stroke-linecap="round" opacity="0.55"/>
		${shine}`;
	}

	// Natural
	if (isFemale) {
		return `
		<path d="M242 96 Q220 50 256 42 Q238 66 258 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<path d="M350 326 Q398 338 408 398 Q382 414 358 394 Q346 410 330 392 Q324 356 340 328 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<ellipse cx="348" cy="330" rx="10" ry="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
		<path d="M124 264 C124 152 206 94 292 94 C374 94 424 166 424 266 C424 340 374 394 310 398 C294 352 286 300 284 252 C246 254 186 248 124 264 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M242 240 Q218 324 238 386 Q268 354 274 284 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		${shine}`;
	}

	// Male natural side
	return `
	<path d="M244 96 Q226 48 264 42 Q246 68 264 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
	<path d="M120 260 C124 148 204 92 294 92 C374 92 426 164 424 262 Q438 286 428 298 L398 308 Q414 334 406 348 L362 360 Q338 386 312 396 C294 350 286 298 284 252 Q232 262 190 242 Q156 270 120 260 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
	${sideLock}
	${shine}`;
}

function backHairSvg(isFemale: boolean, hairStyle: HairStyleId, hair: string): string {
	const dark = shade(hair, 0.24);
	const hi = tint(hair, 0.22);
	const crownBase = `<path d="M98 274 C98 156 168 94 256 94 C344 94 414 156 414 274 C414 352 362 406 256 406 C150 406 98 352 98 274 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>`;
	const crownDetail = `
		<path d="M256 140 Q254 240 256 340" fill="none" stroke="${dark}" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
		<path d="M168 176 Q210 156 244 170 M274 168 Q312 156 348 178" fill="none" stroke="${hi}" stroke-width="9" stroke-linecap="round" opacity="0.45"/>
		<path d="M190 388 Q256 408 322 388" fill="none" stroke="${dark}" stroke-width="5" stroke-linecap="round" opacity="0.35"/>`;

	if (hairStyle === 'spiky') {
		return `
		<path d="M246 96 Q226 42 268 38 Q248 68 268 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<path d="M96 274 C94 152 164 90 256 90 C348 90 418 152 416 274 Q436 296 426 312 Q408 320 394 330 Q412 354 398 368 Q372 374 354 378 Q334 400 314 404 Q282 394 256 392 Q230 394 198 404 Q178 400 158 378 Q140 374 114 368 Q100 354 118 330 Q104 320 86 312 Q76 296 96 274 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		${crownDetail}`;
	}

	if (hairStyle === 'side-swept') {
		return `
		${crownBase}
		<path d="M138 350 Q218 402 316 392 Q376 376 394 328" fill="none" stroke="${dark}" stroke-width="5" stroke-linecap="round"/>
		${crownDetail}`;
	}

	if (hairStyle === 'bob') {
		return `
		<path d="M92 276 C92 152 164 92 256 92 C348 92 420 152 420 276 C422 368 378 422 256 422 C134 422 90 368 92 276 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M150 388 Q256 416 362 388" fill="none" stroke="${dark}" stroke-width="5" stroke-linecap="round"/>
		${crownDetail}`;
	}

	if (hairStyle === 'ponytail') {
		return `
		${crownBase}
		${crownDetail}
		<path d="M236 148 Q192 206 208 332 Q232 368 256 376 Q280 368 304 332 Q320 206 276 148 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M242 156 Q218 234 226 324 M270 156 Q294 234 286 324" fill="none" stroke="${hair}" stroke-width="7" stroke-linecap="round"/>
		<ellipse cx="256" cy="146" rx="22" ry="12" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="4"/>`;
	}

	if (hairStyle === 'curly') {
		return `
		<path d="M96 272 C96 154 168 92 256 92 C344 92 416 154 416 272 Q436 306 414 338 Q422 378 386 394 Q352 416 312 406 Q284 424 256 410 Q228 424 200 406 Q160 416 126 394 Q90 378 98 338 Q76 306 96 272 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M134 328 Q120 360 152 380 M378 328 Q392 360 360 380 M220 376 Q256 398 292 376" fill="none" stroke="${dark}" stroke-width="5" stroke-linecap="round" opacity="0.55"/>
		${crownDetail}`;
	}

	// Natural
	if (isFemale) {
		return `
		<path d="M248 96 Q224 48 264 42 Q246 66 266 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<path d="M126 318 Q74 338 66 402 Q96 416 118 394 Q132 414 146 392 Q150 350 138 320 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M386 318 Q438 338 446 402 Q416 416 394 394 Q380 414 366 392 Q362 350 374 320 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<circle cx="130" cy="322" r="10" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
		<circle cx="382" cy="322" r="10" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
		${crownBase}
		${crownDetail}`;
	}

	// Male natural back
	return `
	<path d="M248 96 Q226 46 266 42 Q246 66 266 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
	<path d="M96 274 C96 154 166 92 256 92 C346 92 416 154 416 274 Q432 296 422 312 L394 326 Q408 352 396 364 L352 376 Q328 400 306 402 L256 392 L206 402 Q184 400 160 376 L116 364 Q104 352 118 326 L90 312 Q80 296 96 274 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
	${crownDetail}`;
}

function chibiSideBase(config: AvatarConfig, hairHex: string): string {
	const isFemale = config.gender === 'female';
	const skin = skinFor(config);
	const hair = safeColor(hairHex);
	const isLongSleeve = config.outfit === 'almamater';
	const shortsFill = config.outfit === 'casual' ? DENIM : KHAKI;
	const shortsShade = config.outfit === 'casual' ? DENIM_SHADE : KHAKI_SHADE;

	const lowerBody = isFemale
		? `
		<path d="M194 560 L316 560 L328 624 Q255 634 182 624 Z" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M218 566 L212 626 M252 566 L252 628 M286 566 L292 626" stroke="${NAVY_DEEP}" stroke-width="3.5" stroke-linecap="round"/>
		<rect x="228" y="622" width="52" height="58" rx="18" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="226" y="662" width="56" height="24" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M198 696 Q198 678 232 678 L274 678 Q292 678 292 698 L292 716 Q246 724 196 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M196 708 L292 708 L290 718 Q244 725 196 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4"/>
		`
		: `
		<path d="M198 560 L314 560 L320 622 Q256 628 192 622 Z" fill="${shortsFill}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M194 606 L318 606" stroke="${shortsShade}" stroke-width="4"/>
		<rect x="226" y="618" width="56" height="62" rx="18" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="224" y="662" width="60" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M196 696 Q196 678 232 678 L278 678 Q296 678 296 698 L296 716 Q246 724 194 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M194 708 L296 708 L294 718 Q244 725 194 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4"/>
		`;

	// Arm sits at z=10 underneath outfit (z=20): short-sleeve outfits expose forearm+hand,
	// long-sleeve almamater exposes only the hand at cuff y=546..574.
	const arm = isLongSleeve
		? `<path d="M236 544 Q234 574 256 576 Q276 574 272 544 Z" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>`
		: `<path d="M238 494 Q232 534 236 572 Q256 584 274 570 Q278 532 274 494 Z" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>`;

	return `
	<g>
		${lowerBody}
		${arm}
		<!-- Neck & slim inner torso tucked strictly inside outfitSide (x=196..315, y=411..568) -->
		<rect x="236" y="388" width="40" height="36" rx="14" fill="${SKIN_SHADE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="212" y="424" width="88" height="124" rx="24" fill="${SURFACE}"/>
		<!-- Side chibi head profile facing left with soft nose curve -->
		<path d="M132 288 C132 184 202 120 282 120 C356 120 404 188 404 280 C404 366 346 408 264 408 C186 408 144 374 138 338 Q124 330 132 314 Q128 302 132 288 Z" fill="${skin}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<!-- Soft cheek blush, expressive chibi side eye & smile -->
		<ellipse cx="186" cy="340" rx="18" ry="10" fill="${BLUSH}" opacity="0.46"/>
		<path d="M148 286 Q162 276 176 286" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
		<ellipse cx="160" cy="309" rx="14" ry="21" fill="#32201C"/>
		<ellipse cx="158" cy="314" rx="10" ry="12" fill="#6F4A3B"/>
		<circle cx="155" cy="300" r="5" fill="#FFFFFF"/>
		<circle cx="164" cy="317" r="2.5" fill="#FFFFFF" opacity="0.85"/>
		<path d="M148 364 Q158 370 170 364" fill="none" stroke="${OUTLINE}" stroke-width="3.5" stroke-linecap="round"/>
		${sideHairSvg(isFemale, config.hairStyle, hair)}
		<!-- Ear -->
		<ellipse cx="292" cy="324" rx="17" ry="23" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M290 314 Q300 324 290 334" fill="none" stroke="${SKIN_SHADE}" stroke-width="3.5" stroke-linecap="round"/>
	</g>`;
}

function chibiBackBase(config: AvatarConfig, hairHex: string): string {
	const isFemale = config.gender === 'female';
	const skin = skinFor(config);
	const hair = safeColor(hairHex);
	const isLongSleeve = config.outfit === 'almamater';
	const shortsFill = config.outfit === 'casual' ? DENIM : KHAKI;
	const shortsShade = config.outfit === 'casual' ? DENIM_SHADE : KHAKI_SHADE;

	const lowerBody = isFemale
		? `
		<path d="M182 568 L330 568 L346 628 Q256 640 166 628 Z" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M206 574 L196 630 M232 574 L228 632 M256 572 L256 634 M280 574 L284 632 M306 574 L316 630" stroke="${NAVY_DEEP}" stroke-width="3.5" stroke-linecap="round"/>
		<rect x="194" y="628" width="44" height="58" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="274" y="628" width="44" height="58" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="192" y="666" width="48" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="272" y="666" width="48" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="184" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="268" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<path d="M184 708 L244 708 L242 718 L186 718 Z M268 708 L328 708 L326 718 L270 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
		`
		: `
		<path d="M184 568 L328 568 L336 624 L264 624 L256 598 L248 624 L176 624 Z" fill="${shortsFill}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M180 612 L248 612 M264 612 L332 612" stroke="${shortsShade}" stroke-width="3.5"/>
		<rect x="192" y="624" width="46" height="62" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="274" y="624" width="46" height="62" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="190" y="666" width="50" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="272" y="666" width="50" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="184" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="268" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<path d="M184 708 L244 708 L242 718 L186 718 Z M268 708 L328 708 L326 718 L270 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
		`;

	// Calibrated to sleeve cuff coordinates of outfitBackLong (almamater) vs outfitBack (pdh/casual)
	const arms = isLongSleeve
		? `
		<ellipse cx="116" cy="548" rx="19" ry="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<ellipse cx="396" cy="548" rx="19" ry="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		`
		: `
		<path d="M150 492 L124 544" stroke="${OUTLINE}" stroke-width="25" stroke-linecap="round"/>
		<path d="M150 492 L124 544" stroke="${skin}" stroke-width="16" stroke-linecap="round"/>
		<path d="M362 492 L388 544" stroke="${OUTLINE}" stroke-width="25" stroke-linecap="round"/>
		<path d="M362 492 L388 544" stroke="${skin}" stroke-width="16" stroke-linecap="round"/>
		<circle cx="122" cy="548" r="13" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<circle cx="390" cy="548" r="13" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		`;

	return `
	<g>
		${lowerBody}
		${arms}
		<!-- Slim inner core tucked strictly inside outfitBack (x=180..332, y=412..585) -->
		<rect x="196" y="424" width="120" height="136" rx="26" fill="${SURFACE}"/>
		<!-- Natural chibi ears matching base_back.png -->
		<ellipse cx="102" cy="326" rx="14" ry="22" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<ellipse cx="410" cy="326" rx="14" ry="22" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		${backHairSvg(isFemale, config.hairStyle, hair)}
	</g>`;
}

function chibiThreeQuarterNaturalHair(isFemale: boolean, hairHex: string): string {
	const dark = shade(hairHex, 0.24);
	const hi = tint(hairHex, 0.26);
	const twinTail = isFemale
		? `
		<path d="M356 322 Q404 334 412 392 Q388 408 364 388 Q352 404 336 386 Q332 350 346 324 Z" fill="${hairHex}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<ellipse cx="354" cy="326" rx="10" ry="13" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>`
		: '';
	const bangs = isFemale
		? `M78 286 C74 148 148 86 242 86 C336 86 402 152 396 286 L378 332 Q366 300 364 252 Q314 268 256 266 Q204 268 152 254 Q118 266 104 294 L94 328 Z`
		: `M76 284 C72 146 148 84 244 84 C338 84 404 150 398 282 L378 334 Q366 296 364 250 Q332 232 302 262 Q272 222 238 262 Q204 224 174 260 Q144 234 116 262 Q104 296 92 328 Z`;

	return `
	<g>
		${twinTail}
		<path d="M226 90 Q208 42 248 38 Q228 64 248 90 Z" fill="${hairHex}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<path d="${bangs}" fill="${hairHex}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<path d="M144 196 Q154 228 156 252 M254 190 Q258 224 256 254 M340 202 Q334 234 334 258" fill="none" stroke="${dark}" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
		<path d="M138 148 Q194 128 242 142 M268 142 Q314 132 346 154" fill="none" stroke="${hi}" stroke-width="8.5" stroke-linecap="round" opacity="0.5"/>
	</g>`;
}

function chibiThreeQuarterBase(config: AvatarConfig, hairHex: string): string {
	const isFemale = config.gender === 'female';
	const skin = skinFor(config);
	const hair = safeColor(hairHex);
	const isLongSleeve = config.outfit === 'almamater';
	const shortsFill = config.outfit === 'casual' ? DENIM : KHAKI;
	const shortsShade = config.outfit === 'casual' ? DENIM_SHADE : KHAKI_SHADE;

	const lowerBody = isFemale
		? `
		<path d="M164 566 L308 566 L324 624 Q236 636 148 624 Z" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M192 572 L182 626 M222 572 L218 628 M252 572 L254 628 M282 572 L292 626" stroke="${NAVY_DEEP}" stroke-width="3.5" stroke-linecap="round"/>
		<rect x="174" y="624" width="44" height="58" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="248" y="624" width="44" height="58" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="172" y="664" width="48" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="246" y="664" width="48" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M162 698 Q162 680 192 680 L216 680 Q226 680 226 698 L226 716 Q194 722 160 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M236 698 Q236 680 266 680 L292 680 Q302 680 302 698 L302 716 Q268 722 234 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M160 708 L226 708 L224 717 L162 717 Z M234 708 L302 708 L300 717 L236 717 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
		`
		: `
		<path d="M168 566 L306 566 L314 620 L242 620 L234 594 L226 620 L158 620 Z" fill="${shortsFill}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M162 608 L226 608 M242 608 L310 608" stroke="${shortsShade}" stroke-width="3.5"/>
		<rect x="174" y="620" width="46" height="62" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="248" y="620" width="46" height="62" rx="16" fill="${skin}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="172" y="664" width="50" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="246" y="664" width="50" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M162 698 Q162 680 192 680 L218 680 Q228 680 228 698 L228 716 Q194 722 160 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M236 698 Q236 680 266 680 L294 680 Q304 680 304 698 L304 716 Q268 722 234 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M160 708 L228 708 L226 717 L162 717 Z M234 708 L304 708 L302 717 L236 717 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
		`;

	const arms = isLongSleeve
		? `
		<ellipse cx="108" cy="548" rx="17" ry="15" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<ellipse cx="374" cy="548" rx="17" ry="15" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		`
		: `
		<path d="M138 492 L116 544" stroke="${OUTLINE}" stroke-width="24" stroke-linecap="round"/>
		<path d="M138 492 L116 544" stroke="${skin}" stroke-width="15" stroke-linecap="round"/>
		<path d="M338 492 L362 544" stroke="${OUTLINE}" stroke-width="24" stroke-linecap="round"/>
		<path d="M338 492 L362 544" stroke="${skin}" stroke-width="15" stroke-linecap="round"/>
		<circle cx="114" cy="548" r="12.5" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<circle cx="364" cy="548" r="12.5" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		`;

	const backHair =
		config.hairStyle !== 'natural' ? hairBack(config.hairStyle, hair, config) : '';
	const topHair =
		config.hairStyle === 'natural'
			? chibiThreeQuarterNaturalHair(isFemale, hair)
			: hairTop(config.hairStyle, hair, config);

	return `
	<g>
		${backHair}
		${lowerBody}
		${arms}
		<!-- Neck & slim inner torso tucked cleanly inside 3/4 outfit PNG -->
		<rect x="212" y="390" width="40" height="36" rx="14" fill="${SKIN_SHADE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="178" y="424" width="112" height="142" rx="26" fill="${SURFACE}"/>
		<!-- 3/4 Chibi Head turned slightly left matching base_three-quarter.png landmarks -->
		<path d="M94 286 C94 176 160 104 242 104 C330 104 392 178 392 276 C392 366 332 406 238 406 C150 406 100 370 98 334 Q88 322 94 308 Z" fill="${skin}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<!-- Right ear -->
		<ellipse cx="384" cy="324" rx="15" ry="22" fill="${skin}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M382 314 Q390 324 382 334" fill="none" stroke="${SKIN_SHADE}" stroke-width="3.2" stroke-linecap="round"/>
		<!-- 3/4 Eyebrows, eyes, blush & smile -->
		<path d="M124 275 Q140 267 156 275 M252 275 Q271 266 290 275" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
		<ellipse cx="140" cy="317" rx="19" ry="24" fill="#32201C"/>
		<ellipse cx="140" cy="322" rx="13" ry="13.5" fill="#6F4A3B"/>
		<circle cx="134" cy="308" r="6" fill="#FFFFFF"/>
		<circle cx="146" cy="324" r="3" fill="#FFFFFF" opacity="0.85"/>
		<ellipse cx="271" cy="317" rx="19" ry="24" fill="#32201C"/>
		<ellipse cx="271" cy="322" rx="13" ry="13.5" fill="#6F4A3B"/>
		<circle cx="265" cy="308" r="6" fill="#FFFFFF"/>
		<circle cx="277" cy="324" r="3" fill="#FFFFFF" opacity="0.85"/>
		<ellipse cx="126" cy="347" rx="16" ry="8" fill="${BLUSH}" opacity="0.46"/>
		<ellipse cx="302" cy="347" rx="17" ry="8" fill="${BLUSH}" opacity="0.46"/>
		<path d="M193 369 Q204 378 215 369" fill="none" stroke="${OUTLINE}" stroke-width="3.6" stroke-linecap="round"/>
		${topHair}
	</g>`;
}

function hairTop(style: HairStyleId, color: string, config: AvatarConfig): string {
	if (style === 'natural') return '';
	const dark = shade(color, 0.24);
	const hi = tint(color, 0.28);
	const skin = skinFor(config);

	// Smooth forehead-only skin under-mask: dips over center forehead bangs (y<=282) while
	// arching cleanly above eyebrows (y<=266) and never overlapping outer hair or cheek edges.
	const skinUnderMask = `
		<path d="M132 272 C128 190 176 164 256 164 C336 164 384 190 380 272 Q334 264 296 275 Q256 286 216 275 Q178 264 132 272 Z" fill="${skin}"/>`;

	const sideFramingLocks = `
		<path d="M104 276 Q106 342 128 380 Q138 344 134 276 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
		<path d="M408 276 Q406 342 384 380 Q374 344 378 276 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>`;

	const shine = `<path d="M156 146 Q204 124 244 140 M274 140 Q318 126 360 150" fill="none" stroke="${hi}" stroke-width="9" stroke-linecap="round" opacity="0.5"/>`;

	let inner = '';
	switch (style) {
		case 'spiky':
			inner = `
			<g>
				${skinUnderMask}
				${sideFramingLocks}
				<path d="M244 86 Q228 34 270 32 Q250 60 268 86 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<!-- Full-coverage crown + tapered bangs reaching down to y=278..282 -->
				<path d="M78 294 C66 146 150 78 256 78 C362 78 446 146 434 294 L406 352 Q390 318 390 268 Q372 254 352 278 Q332 252 308 282 Q284 248 256 284 Q228 248 204 282 Q180 252 160 278 Q140 254 122 268 Q122 318 106 352 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M188 182 Q204 228 210 268 M256 176 Q260 226 258 270 M324 182 Q312 228 310 268" fill="none" stroke="${dark}" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
				${shine}
			</g>`;
			break;
		case 'side-swept':
			inner = `
			<g>
				${skinUnderMask}
				${sideFramingLocks}
				<path d="M78 296 C68 144 150 78 256 78 C362 78 444 144 432 296 L404 360 Q380 328 378 272 Q338 260 288 258 Q212 248 134 274 Q116 316 104 344 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M138 216 Q230 204 328 242 M368 244 Q392 290 386 346" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round" opacity="0.5"/>
				${shine}
			</g>`;
			break;
		case 'bob':
			inner = `
			<g>
				${skinUnderMask}
				<path d="M76 286 C66 144 148 78 256 78 C364 78 446 144 436 286 Q444 358 412 406 Q380 396 380 326 Q384 270 386 250 Q326 280 256 276 Q186 280 126 250 Q128 270 132 326 Q132 396 100 406 Q68 358 76 286 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M108 264 Q98 336 112 388 M404 264 Q414 336 400 388 M206 206 Q208 242 206 268 M306 206 Q304 242 306 268" fill="none" stroke="${dark}" stroke-width="3.8" stroke-linecap="round" opacity="0.45"/>
				${shine}
			</g>`;
			break;
		case 'ponytail':
			inner = `
			<g>
				${skinUnderMask}
				${sideFramingLocks}
				<path d="M80 292 C70 144 152 78 256 78 C360 78 442 144 432 292 L406 346 Q394 310 390 252 Q328 280 256 272 Q184 280 122 252 Q118 310 106 346 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M200 198 Q202 232 198 262 M312 198 Q310 232 314 262" fill="none" stroke="${dark}" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
				<ellipse cx="332" cy="118" rx="15" ry="10" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="4"/>
				${shine}
			</g>`;
			break;
		case 'curly':
			inner = `
			<g>
				${skinUnderMask}
				${sideFramingLocks}
				<path d="M78 282 C62 142 148 76 256 76 C364 76 450 142 434 282 Q450 314 426 340 Q400 348 392 318 Q388 272 390 252 Q370 280 336 268 Q312 286 280 272 Q256 288 232 272 Q200 286 176 268 Q142 280 122 252 Q124 272 120 318 Q112 348 86 340 Q62 314 78 282 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M148 218 Q162 246 180 258 M254 210 Q256 242 256 270 M364 218 Q350 246 332 258" fill="none" stroke="${dark}" stroke-width="3.5" stroke-linecap="round" opacity="0.45"/>
				${shine}
			</g>`;
			break;
	}

	if (is3qView(config)) {
		return `<g transform="translate(239,0) scale(0.94,1) translate(-256,0)">${inner}</g>`;
	}
	return inner;
}

function hairBack(style: HairStyleId, color: string, config: AvatarConfig): string {
	const dark = shade(color, 0.24);
	let inner = '';
	if (style === 'ponytail') {
		inner = `
		<g>
			<path d="M336 122 Q418 150 426 266 Q424 334 388 366 Q364 338 370 272 Q368 198 326 164 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
			<path d="M362 178 Q398 228 390 318" fill="none" stroke="${dark}" stroke-width="7" stroke-linecap="round" opacity="0.48"/>
		</g>`;
	} else if (style === 'curly') {
		inner = `
		<g>
			<path d="M108 264 Q64 294 84 338 Q72 374 108 386 Q134 386 142 350 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
			<path d="M404 264 Q448 294 428 338 Q440 374 404 386 Q378 386 370 350 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
			<path d="M98 326 Q114 344 108 366 M414 326 Q398 344 404 366" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
		</g>`;
	}
	if (!inner) return '';
	if (is3qView(config)) {
		return `<g transform="translate(239,0) scale(0.94,1) translate(-256,0)">${inner}</g>`;
	}
	return inner;
}

interface FaceMetrics {
	lx: number;
	rx: number;
	ey: number;
	mx: number;
	my: number;
	eyeRx: number;
	eyeRy: number;
	patchRxL: number;
	patchRxR: number;
	patchRy: number;
	skin: string;
	wideMouthMask: boolean;
}

function faceMetricsFor(config: AvatarConfig): FaceMetrics {
	const skin = skinFor(config);
	if (is3qView(config)) {
		return {
			lx: 140,
			rx: 271,
			ey: 317,
			mx: 204,
			my: 372,
			eyeRx: 19,
			eyeRy: 24,
			patchRxL: 28,
			patchRxR: 41,
			patchRy: 35,
			skin,
			wideMouthMask: false
		};
	}
	if (config.gender === 'female' && config.outfit !== 'almamater') {
		return {
			lx: 180,
			rx: 331,
			ey: 320,
			mx: 253,
			my: 368,
			eyeRx: 22,
			eyeRy: 26,
			patchRxL: 42,
			patchRxR: 42,
			patchRy: 38,
			skin,
			wideMouthMask: true
		};
	}
	if (config.gender === 'female') {
		return {
			lx: 182,
			rx: 329,
			ey: 319,
			mx: 256,
			my: 375,
			eyeRx: 22,
			eyeRy: 26,
			patchRxL: 41,
			patchRxR: 41,
			patchRy: 37,
			skin,
			wideMouthMask: false
		};
	}
	return {
		lx: 182,
		rx: 329,
		ey: 315,
		mx: 254,
		my: 366,
		eyeRx: 22,
		eyeRy: 25,
		patchRxL: 41,
		patchRxR: 41,
		patchRy: 35,
		skin,
		wideMouthMask: false
	};
}

function expressionSvg(id: string, config: AvatarConfig): string {
	const m = faceMetricsFor(config);
	const eyePatch = (cx: number, isLeft: boolean) =>
		`<ellipse cx="${cx}" cy="${m.ey}" rx="${isLeft ? m.patchRxL : m.patchRxR}" ry="${m.patchRy}" fill="${m.skin}"/>`;
	const browPatch = (cx: number) =>
		`<ellipse cx="${cx}" cy="${m.ey - 44}" rx="30" ry="13" fill="${m.skin}"/>`;
	const mouthPatch = () =>
		`<ellipse cx="${m.mx}" cy="${m.my}" rx="${m.wideMouthMask ? 30 : 23}" ry="${m.wideMouthMask ? 19 : 14}" fill="${m.skin}"/>`;

	const chibiEye = (cx: number, pupilDx = 0, pupilDy = 0, sparkle = false, watery = false) => {
		const rx = m.eyeRx;
		const ry = m.eyeRy;
		return `
		<ellipse cx="${cx}" cy="${m.ey}" rx="${rx}" ry="${ry}" fill="#32201C"/>
		<ellipse cx="${cx + pupilDx}" cy="${m.ey + 5 + pupilDy}" rx="${rx * 0.68}" ry="${ry * 0.56}" fill="#6F4A3B"/>
		<circle cx="${cx - rx * 0.34 + pupilDx}" cy="${m.ey - ry * 0.36 + pupilDy}" r="${Math.max(5.5, rx * 0.34)}" fill="#FFFFFF"/>
		<circle cx="${cx + rx * 0.3 + pupilDx}" cy="${m.ey + ry * 0.28 + pupilDy}" r="${Math.max(3, rx * 0.17)}" fill="#FFFFFF" opacity="0.85"/>
		${sparkle
				? `<path d="M${cx} ${m.ey - 9} L${cx + 3} ${m.ey - 2} L${cx + 10} ${m.ey} L${cx + 3} ${m.ey + 2} L${cx} ${m.ey + 9} L${cx - 3} ${m.ey + 2} L${cx - 10} ${m.ey} L${cx - 3} ${m.ey - 2} Z" fill="#FDE047"/>`
				: ''
			}
		${watery
				? `<ellipse cx="${cx}" cy="${m.ey + ry * 0.62}" rx="${rx * 0.6}" ry="4.5" fill="#BFDBFE" opacity="0.85"/>`
				: ''
			}`;
	};

	switch (id) {
		case 'expression-happy':
			return `
			<g>
				${eyePatch(m.lx, true)}
				${eyePatch(m.rx, false)}
				${browPatch(m.lx)}
				${browPatch(m.rx)}
				${mouthPatch()}
				<path d="M${m.lx - 18} ${m.ey - 42} Q${m.lx} ${m.ey - 50} ${m.lx + 18} ${m.ey - 40}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
				<path d="M${m.rx - 18} ${m.ey - 40} Q${m.rx} ${m.ey - 50} ${m.rx + 18} ${m.ey - 42}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
				${chibiEye(m.lx)}
				${chibiEye(m.rx)}
				<ellipse cx="${m.lx - 14}" cy="${m.ey + 31}" rx="18" ry="8" fill="${BLUSH}" opacity="0.48"/>
				<ellipse cx="${m.rx + 14}" cy="${m.ey + 31}" rx="18" ry="8" fill="${BLUSH}" opacity="0.48"/>
				<!-- Cheerful open smile -->
				<path d="M${m.mx - 19} ${m.my - 5} Q${m.mx} ${m.my - 2} ${m.mx + 19} ${m.my - 5} Q${m.mx + 16} ${m.my + 16} ${m.mx} ${m.my + 16} Q${m.mx - 16} ${m.my + 16} ${m.mx - 19} ${m.my - 5} Z" fill="#C94A52" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
				<path d="M${m.mx - 11} ${m.my + 7} Q${m.mx} ${m.my + 2} ${m.mx + 11} ${m.my + 7} Q${m.mx + 6} ${m.my + 14} ${m.mx} ${m.my + 14} Q${m.mx - 6} ${m.my + 14} ${m.mx - 11} ${m.my + 7} Z" fill="#F79DA0"/>
				<!-- Sparkle accents -->
				<path d="M74 224 L78 236 L90 240 L78 244 L74 256 L70 244 L58 240 L70 236 Z" fill="${YELLOW}" stroke="${OUTLINE}" stroke-width="2.5"/>
				<path d="M438 194 L441 202 L449 205 L441 208 L438 216 L435 208 L427 205 L435 202 Z" fill="${YELLOW}" stroke="${OUTLINE}" stroke-width="2"/>
			</g>`;

		case 'expression-thinking':
			return `
			<g>
				${eyePatch(m.lx, true)}
				${eyePatch(m.rx, false)}
				${browPatch(m.lx)}
				${browPatch(m.rx)}
				${mouthPatch()}
				<path d="M${m.lx - 18} ${m.ey - 40} Q${m.lx} ${m.ey - 50} ${m.lx + 18} ${m.ey - 40}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
				<path d="M${m.rx - 18} ${m.ey - 48} Q${m.rx} ${m.ey - 42} ${m.rx + 18} ${m.ey - 48}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
				${chibiEye(m.lx, 3, -3)}
				${chibiEye(m.rx, 3, -3)}
				<path d="M${m.mx - 10} ${m.my + 2} Q${m.mx} ${m.my - 5} ${m.mx + 10} ${m.my + 2}" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round"/>
				<!-- Small thought cloud -->
				<g opacity="0.94">
					<circle cx="96" cy="158" r="6" fill="${SURFACE}" stroke="#94A3B8" stroke-width="2.5"/>
					<circle cx="82" cy="142" r="9" fill="${SURFACE}" stroke="#94A3B8" stroke-width="2.5"/>
					<path d="M46 116 C40 100 54 88 68 92 C74 78 96 78 104 92 C118 90 128 106 118 118 C122 130 106 136 94 132 C84 138 66 136 60 128 C48 132 40 124 46 116 Z" fill="${SURFACE}" stroke="#94A3B8" stroke-width="3"/>
				</g>
			</g>`;

		case 'expression-surprised':
			return `
			<g>
				${eyePatch(m.lx, true)}
				${eyePatch(m.rx, false)}
				${browPatch(m.lx)}
				${browPatch(m.rx)}
				${mouthPatch()}
				<path d="M${m.lx - 18} ${m.ey - 44} Q${m.lx} ${m.ey - 54} ${m.lx + 18} ${m.ey - 44}" fill="none" stroke="${OUTLINE}" stroke-width="4.2" stroke-linecap="round"/>
				<path d="M${m.rx - 18} ${m.ey - 44} Q${m.rx} ${m.ey - 54} ${m.rx + 18} ${m.ey - 44}" fill="none" stroke="${OUTLINE}" stroke-width="4.2" stroke-linecap="round"/>
				${chibiEye(m.lx)}
				${chibiEye(m.rx)}
				<ellipse cx="${m.mx}" cy="${m.my}" rx="10" ry="12" fill="#B94B4B" stroke="${OUTLINE}" stroke-width="3.5"/>
			</g>`;

		case 'expression-talking':
			return `
			<g>
				${mouthPatch()}
				<path d="M${m.mx - 17} ${m.my - 5} Q${m.mx} ${m.my - 8} ${m.mx + 17} ${m.my - 5} Q${m.mx + 15} ${m.my + 14} ${m.mx} ${m.my + 14} Q${m.mx - 15} ${m.my + 14} ${m.mx - 17} ${m.my - 5} Z" fill="#C94A52" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
				<path d="M${m.mx - 10} ${m.my + 6} Q${m.mx} ${m.my + 1} ${m.mx + 10} ${m.my + 6} Q${m.mx + 5} ${m.my + 12} ${m.mx} ${m.my + 12} Q${m.mx - 5} ${m.my + 12} ${m.mx - 10} ${m.my + 6} Z" fill="#F79DA0"/>
			</g>`;

		case 'expression-winking':
			return `
			<g>
				${eyePatch(m.rx, false)}
				${mouthPatch()}
				<path d="M${m.rx - 22} ${m.ey + 4} Q${m.rx} ${m.ey - 16} ${m.rx + 22} ${m.ey + 4}" fill="none" stroke="${OUTLINE}" stroke-width="5.2" stroke-linecap="round"/>
				<path d="M${m.mx - 14} ${m.my - 2} Q${m.mx - 7} ${m.my + 7} ${m.mx} ${m.my - 1} Q${m.mx + 7} ${m.my + 7} ${m.mx + 14} ${m.my - 2}" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
			</g>`;

		case 'expression-focused':
			return `
			<g>
				${eyePatch(m.lx, true)}
				${eyePatch(m.rx, false)}
				${browPatch(m.lx)}
				${browPatch(m.rx)}
				${mouthPatch()}
				<path d="M${m.lx - 18} ${m.ey - 46} L${m.lx + 20} ${m.ey - 38} M${m.rx + 18} ${m.ey - 46} L${m.rx - 20} ${m.ey - 38}" fill="none" stroke="${OUTLINE}" stroke-width="4.5" stroke-linecap="round"/>
				${chibiEye(m.lx, 0, 0, true)}
				${chibiEye(m.rx, 0, 0, true)}
				<path d="M${m.mx - 13} ${m.my + 2} Q${m.mx + 2} ${m.my + 7} ${m.mx + 14} ${m.my - 3}" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round"/>
			</g>`;

		case 'expression-shy':
			return `
			<g>
				${browPatch(m.lx)}
				${browPatch(m.rx)}
				${mouthPatch()}
				<path d="M${m.lx - 18} ${m.ey - 38} Q${m.lx} ${m.ey - 46} ${m.lx + 18} ${m.ey - 42}" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round"/>
				<path d="M${m.rx - 18} ${m.ey - 42} Q${m.rx} ${m.ey - 46} ${m.rx + 18} ${m.ey - 38}" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round"/>
				<ellipse cx="${m.lx - 14}" cy="${m.ey + 31}" rx="22" ry="10" fill="${BLUSH}" opacity="0.65"/>
				<ellipse cx="${m.rx + 14}" cy="${m.ey + 31}" rx="22" ry="10" fill="${BLUSH}" opacity="0.65"/>
				<path d="M${m.lx - 22} ${m.ey + 33} l4 -7 M${m.lx - 13} ${m.ey + 33} l4 -7 M${m.rx + 10} ${m.ey + 33} l4 -7 M${m.rx + 19} ${m.ey + 33} l4 -7" stroke="#E06D60" stroke-width="2.5" stroke-linecap="round"/>
				<path d="M${m.mx - 12} ${m.my - 1} Q${m.mx - 4} ${m.my + 5} ${m.mx} ${m.my} Q${m.mx + 4} ${m.my + 5} ${m.mx + 12} ${m.my - 1}" fill="none" stroke="${OUTLINE}" stroke-width="3.5" stroke-linecap="round"/>
			</g>`;

		case 'expression-sad':
			return `
			<g>
				${eyePatch(m.lx, true)}
				${eyePatch(m.rx, false)}
				${browPatch(m.lx)}
				${browPatch(m.rx)}
				${mouthPatch()}
				<path d="M${m.lx - 18} ${m.ey - 38} Q${m.lx} ${m.ey - 44} ${m.lx + 18} ${m.ey - 46}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
				<path d="M${m.rx - 18} ${m.ey - 46} Q${m.rx} ${m.ey - 44} ${m.rx + 18} ${m.ey - 38}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round"/>
				${chibiEye(m.lx, 0, 2, false, true)}
				${chibiEye(m.rx, 0, 2, false, true)}
				<path d="M${m.mx - 11} ${m.my + 5} Q${m.mx} ${m.my - 5} ${m.mx + 11} ${m.my + 5}" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round"/>
				<!-- Gloom vertical lines -->
				<path d="M402 152 V190 M416 144 V184 M430 156 V192" stroke="#3B82F6" stroke-width="5" stroke-linecap="round" opacity="0.82"/>
			</g>`;

		default:
			return '';
	}
}

function glassesFrame(id: GlassesId, config: AvatarConfig): string {
	const stroke = id === 'slim-black' ? '#1E2430' : id === 'retro' ? '#6E3B1E' : GOLD;
	const lensFill = id === 'retro' ? '#FFF2D6' : id === 'slim-black' ? '#D8F0FF' : '#E0F2FE';
	const sw = id === 'retro' ? 7 : id === 'slim-black' ? 5.5 : 4.5;

	if (config.viewAngle === 'side') {
		const lens =
			id === 'slim-black'
				? `<rect x="136" y="280" width="44" height="58" rx="14" fill="${lensFill}" fill-opacity="0.24" stroke="${stroke}" stroke-width="${sw}"/>`
				: `<ellipse cx="158" cy="308" rx="22" ry="30" fill="${lensFill}" fill-opacity="0.24" stroke="${stroke}" stroke-width="${sw}"/>`;
		return `
		<g>
			${lens}
			<path d="M180 304 L294 316" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>
			<path d="M148 292 L162 308" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
		</g>`;
	}

	const m = faceMetricsFor(config);
	const is3q = is3qView(config);
	const rxL = is3q ? 31 : 38;
	const rxR = is3q ? 36 : 38;
	const ry = 36;
	const leftTempleX = is3q ? 102 : 114;
	const rightTempleX = is3q ? 372 : 398;

	if (id === 'slim-black') {
		const wL = is3q ? 68 : 84;
		const wR = is3q ? 78 : 84;
		const h = 62;
		return `
		<g>
			<rect x="${m.lx - wL / 2}" y="${m.ey - h / 2}" width="${wL}" height="${h}" rx="20" fill="${lensFill}" fill-opacity="0.22" stroke="${stroke}" stroke-width="${sw}"/>
			<rect x="${m.rx - wR / 2}" y="${m.ey - h / 2}" width="${wR}" height="${h}" rx="20" fill="${lensFill}" fill-opacity="0.22" stroke="${stroke}" stroke-width="${sw}"/>
			<path d="M${m.lx + wL / 2} ${m.ey - 4} Q${(m.lx + m.rx) / 2} ${m.ey - 12} ${m.rx - wR / 2} ${m.ey - 4}" fill="none" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round"/>
			<path d="M${leftTempleX} ${m.ey - 10} L${m.lx - wL / 2} ${m.ey - 4} M${m.rx + wR / 2} ${m.ey - 4} L${rightTempleX} ${m.ey - 10}" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round"/>
			<path d="M${m.lx - 18} ${m.ey - 16} L${m.lx - 2} ${m.ey} M${m.rx - 18} ${m.ey - 16} L${m.rx - 2} ${m.ey}" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.65"/>
		</g>`;
	}

	return `
	<g>
		<ellipse cx="${m.lx}" cy="${m.ey}" rx="${rxL}" ry="${ry}" fill="${lensFill}" fill-opacity="0.24" stroke="${stroke}" stroke-width="${sw}"/>
		<ellipse cx="${m.rx}" cy="${m.ey}" rx="${rxR}" ry="${ry}" fill="${lensFill}" fill-opacity="0.24" stroke="${stroke}" stroke-width="${sw}"/>
		<path d="M${m.lx + rxL} ${m.ey - 4} Q${(m.lx + m.rx) / 2} ${m.ey - 12} ${m.rx - rxR} ${m.ey - 4}" fill="none" stroke="${stroke}" stroke-width="${sw * 0.85}" stroke-linecap="round"/>
		<path d="M${leftTempleX} ${m.ey - 10} L${m.lx - rxL} ${m.ey - 4} M${m.rx + rxR} ${m.ey - 4} L${rightTempleX} ${m.ey - 10}" stroke="${stroke}" stroke-width="${sw * 0.85}" stroke-linecap="round"/>
		<path d="M${m.lx - 16} ${m.ey - 18} L${m.lx} ${m.ey - 2} M${m.rx - 16} ${m.ey - 18} L${m.rx} ${m.ey - 2}" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.72"/>
	</g>`;
}

function accessory(id: string, config: AvatarConfig): string {
	const angle = config.viewAngle;
	const is3q = is3qView(config);

	if (id === 'accessory-lanyard') {
		if (angle === 'back') {
			return `
			<g>
				<path d="M226 416 Q256 426 286 416" fill="none" stroke="${ORANGE}" stroke-width="6.5" stroke-linecap="round"/>
				<path d="M226 416 Q256 426 286 416" fill="none" stroke="${OUTLINE}" stroke-width="2" stroke-linecap="round" opacity="0.28"/>
			</g>`;
		}
		if (angle === 'side') {
			return `
			<g>
				<path d="M244 416 Q226 456 212 490" fill="none" stroke="${ORANGE}" stroke-width="8.5" stroke-linecap="round"/>
				<rect x="200" y="490" width="22" height="34" rx="5" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3"/>
				<rect x="200" y="490" width="22" height="10" rx="4" fill="${NAVY}"/>
			</g>`;
		}
		const cx = is3q ? 232 : 256;
		return `
		<g>
			<path d="M${cx - 23} 418 Q${cx - 18} 454 ${cx - 6} 488 L${cx + 6} 488 Q${cx + 18} 454 ${cx + 23} 418" fill="none" stroke="${ORANGE}" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/>
			<path d="M${cx - 23} 418 Q${cx - 18} 454 ${cx - 6} 488 L${cx + 6} 488 Q${cx + 18} 454 ${cx + 23} 418" fill="none" stroke="${OUTLINE}" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.16"/>
			<rect x="${cx - 8}" y="484" width="16" height="10" rx="3.5" fill="#94A3B8" stroke="${OUTLINE}" stroke-width="2.8"/>
			<rect x="${cx - 24}" y="494" width="48" height="37" rx="7" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.2"/>
			<rect x="${cx - 24}" y="494" width="48" height="12" rx="4.5" fill="${NAVY}"/>
			<circle cx="${cx - 11}" cy="517" r="5" fill="${SKY}"/>
			<line x1="${cx}" y1="513" x2="${cx + 16}" y2="513" stroke="${NAVY}" stroke-width="2.8" stroke-linecap="round"/>
			<line x1="${cx}" y1="521" x2="${cx + 12}" y2="521" stroke="#94A3B8" stroke-width="2.8" stroke-linecap="round"/>
		</g>`;
	}

	if (id === 'accessory-headset') {
		if (angle === 'side') {
			return `
			<g>
				<path d="M242 82 C288 86 306 176 296 296" fill="none" stroke="${NAVY}" stroke-width="13" stroke-linecap="round"/>
				<rect x="274" y="294" width="40" height="66" rx="16" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
				<rect x="284" y="308" width="16" height="38" rx="7" fill="${ORANGE}"/>
				<path d="M276 346 Q226 376 164 368" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
				<ellipse cx="160" cy="368" rx="9" ry="6" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="3"/>
			</g>`;
		}
		if (angle === 'back') {
			return `
			<g>
				<path d="M76 308 C72 118 154 74 256 74 C358 74 440 118 436 308" fill="none" stroke="${NAVY}" stroke-width="14" stroke-linecap="round"/>
				<rect x="64" y="292" width="32" height="70" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
				<rect x="70" y="308" width="12" height="38" rx="6" fill="${ORANGE}"/>
				<rect x="416" y="292" width="32" height="70" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
				<rect x="430" y="308" width="12" height="38" rx="6" fill="${ORANGE}"/>
			</g>`;
		}
		if (is3q) {
			return `
			<g>
				<path d="M64 302 C60 116 142 74 238 74 C336 74 404 120 396 302" fill="none" stroke="${NAVY}" stroke-width="13" stroke-linecap="round"/>
				<rect x="52" y="290" width="24" height="62" rx="11" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
				<rect x="368" y="292" width="34" height="68" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
				<rect x="382" y="306" width="12" height="38" rx="6" fill="${ORANGE}"/>
				<path d="M368 352 Q310 388 222 380" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
				<ellipse cx="218" cy="380" rx="9" ry="6" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="3"/>
			</g>`;
		}
		return `
		<g>
			<path d="M70 308 C64 114 150 72 256 72 C362 72 448 114 442 308" fill="none" stroke="${NAVY}" stroke-width="14" stroke-linecap="round"/>
			<path d="M70 308 C64 114 150 72 256 72 C362 72 448 114 442 308" fill="none" stroke="${OUTLINE}" stroke-width="3.5" stroke-linecap="round" opacity="0.32"/>
			<rect x="56" y="290" width="32" height="72" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
			<rect x="62" y="306" width="12" height="40" rx="6" fill="${ORANGE}"/>
			<rect x="424" y="290" width="32" height="72" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
			<rect x="438" y="306" width="12" height="40" rx="6" fill="${ORANGE}"/>
			<path d="M80 354 Q108 388 186 382" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
			<ellipse cx="190" cy="382" rx="9" ry="6" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="3"/>
		</g>`;
	}

	// Earring
	const stud = (cx: number, cy: number) => `
		<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="${GOLD}" stroke-width="4"/>
		<circle cx="${cx}" cy="${cy + 12}" r="5.5" fill="${SKY}" stroke="${OUTLINE}" stroke-width="2.5"/>
		<circle cx="${cx - 1.5}" cy="${cy + 10.5}" r="1.8" fill="#FFFFFF"/>`;

	if (angle === 'side') return `<g>${stud(294, 346)}</g>`;
	if (is3q) return `<g>${stud(374, 346)}</g>`;
	return `<g>${stud(96, 352)}${stud(416, 352)}</g>`;
}

function prop(id: string, config: AvatarConfig): string {
	const isSide = config.viewAngle === 'side';
	const dx = isSide ? -194 : 0;
	const dy = isSide ? 8 : 0;

	if (id === 'prop-laptop') {
		return `
		<g transform="translate(${dx},${dy})">
			<rect x="342" y="492" width="118" height="76" rx="9" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.2"/>
			<rect x="351" y="500" width="100" height="60" rx="4" fill="#1E293B"/>
			<line x1="361" y1="513" x2="404" y2="513" stroke="${SKY}" stroke-width="3.8" stroke-linecap="round"/>
			<line x1="361" y1="525" x2="432" y2="525" stroke="${YELLOW}" stroke-width="3.8" stroke-linecap="round"/>
			<line x1="361" y1="537" x2="416" y2="537" stroke="#60A5FA" stroke-width="3.8" stroke-linecap="round"/>
			<line x1="361" y1="549" x2="394" y2="549" stroke="${ORANGE}" stroke-width="3.8" stroke-linecap="round"/>
			<path d="M332 568 L470 568 L478 583 Q401 588 324 583 Z" fill="#CBD5E1" stroke="${OUTLINE}" stroke-width="4.2" stroke-linejoin="round"/>
		</g>`;
	}
	if (id === 'prop-gamepad') {
		return `
		<g transform="translate(${dx},${dy})">
			<path d="M350 518 Q368 504 406 506 Q444 504 462 518 L473 554 Q474 572 456 572 Q441 572 431 553 L381 553 Q371 572 356 572 Q338 572 339 554 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.2" stroke-linejoin="round"/>
			<path d="M366 523 V540 M357 531.5 H375" stroke="${NAVY}" stroke-width="5.5" stroke-linecap="round"/>
			<circle cx="442" cy="524" r="4.5" fill="${ORANGE}"/>
			<circle cx="452" cy="534" r="4.5" fill="${BLUE}"/>
			<circle cx="432" cy="534" r="4.5" fill="${YELLOW}"/>
			<circle cx="442" cy="544" r="4.5" fill="#10B981"/>
		</g>`;
	}
	// coffee
	return `
	<g transform="translate(${dx},${dy})">
		<path d="M380 490 Q373 477 382 466 M399 488 Q392 474 402 462 M418 492 Q413 479 421 468" fill="none" stroke="${SKY}" stroke-width="3.8" stroke-linecap="round" opacity="0.82"/>
		<path d="M428 518 Q451 518 451 540 Q451 562 428 562" fill="none" stroke="${OUTLINE}" stroke-width="8.5" stroke-linecap="round"/>
		<path d="M428 518 Q451 518 451 540 Q451 562 428 562" fill="none" stroke="${SURFACE}" stroke-width="4" stroke-linecap="round"/>
		<rect x="364" y="506" width="68" height="68" rx="14" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.2"/>
		<rect x="366" y="529" width="64" height="21" fill="${ORANGE}" opacity="0.9"/>
		<ellipse cx="398" cy="510" rx="29" ry="7" fill="#6F4E37" stroke="${OUTLINE}" stroke-width="2.8"/>
	</g>`;
}

const ID_ALIASES: Readonly<Record<string, string>> = {
	'male-base-body': 'base-male-side'
};

const HAIR_STYLES: Readonly<Record<string, HairStyleId>> = {
	'hair-natural': 'natural',
	'hair-spiky': 'spiky',
	'hair-side-swept': 'side-swept',
	'hair-bob': 'bob',
	'hair-ponytail': 'ponytail',
	'hair-curly': 'curly'
};

function normalizeId(id: OverlayId): string {
	return ID_ALIASES[id] ?? id;
}

function renderOverlay(id: OverlayId, config: AvatarConfig): string {
	const normalized = normalizeId(id);
	const hairColor = config.hairStyle === 'natural' ? HAIR_DEFAULT : safeColor(config.hairColor);

	if (
		normalized === 'base-male-three-quarter' ||
		normalized === 'base-female-three-quarter'
	) {
		return chibiThreeQuarterBase(config, hairColor);
	}
	if (
		normalized === 'base-male-side' ||
		normalized === 'base-male-front' ||
		normalized === 'base-female-side'
	) {
		return chibiSideBase(config, hairColor);
	}
	if (normalized === 'base-male-back' || normalized === 'base-female-back') {
		return chibiBackBase(config, hairColor);
	}

	if (normalized === 'vfx-particles') {
		return `<circle cx="252" cy="468" r="4" fill="${YELLOW}"/><circle cx="272" cy="442" r="3" fill="${SKY}"/><circle cx="234" cy="432" r="3" fill="${ORANGE}"/>`;
	}

	const hairStyle = HAIR_STYLES[normalized];
	if (hairStyle) return hairTop(hairStyle, hairColor, config);
	if (normalized === 'hair-ponytail-back') return hairBack('ponytail', hairColor, config);
	if (normalized === 'hair-curly-back') return hairBack('curly', hairColor, config);

	if (normalized === 'glasses-none') return '';
	if (normalized.startsWith('glasses-')) {
		return glassesFrame(normalized.replace('glasses-', '') as GlassesId, config);
	}
	if (normalized.startsWith('accessory-')) return accessory(normalized, config);
	if (normalized.startsWith('prop-')) return prop(normalized, config);
	if (normalized.startsWith('expression-')) return expressionSvg(normalized, config);

	return '';
}

/** Full smooth vector SVG overlay for `id`, transparent outside drawn paths. */
export function overlaySvg(id: OverlayId, config: AvatarConfig): string {
	const inner = renderOverlay(id, config);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 768" width="512" height="768" shape-rendering="geometricPrecision">${inner}</svg>`;
}

const CACHE_LIMIT = 320;
const dataUrlCache = new Map<string, string>();

/** Same SVG source as `overlaySvg`, encoded for `<img>` and canvas export. */
export function overlayDataUrl(id: OverlayId, config: AvatarConfig): string {
	const key = `${id}|${config.gender}|${config.outfit}|${config.viewAngle}|${config.hairStyle}|${config.hairColor}`;
	const cached = dataUrlCache.get(key);
	if (cached) return cached;

	const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(overlaySvg(id, config))}`;
	if (dataUrlCache.size >= CACHE_LIMIT) {
		const oldest = dataUrlCache.keys().next().value;
		if (oldest !== undefined) dataUrlCache.delete(oldest);
	}
	dataUrlCache.set(key, url);
	return url;
}

/** Back-mass overlays exist only for styles that flow behind the head. */
export function hairBackOverlay(style: HairStyleId): OverlayId | null {
	return style === 'ponytail' || style === 'curly' ? `hair-${style}-back` : null;
}
