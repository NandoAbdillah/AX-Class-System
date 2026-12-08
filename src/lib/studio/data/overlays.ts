/**
 * Smooth vector chibi overlays for the A10 Avatar Studio.
 *
 * Every overlay renders on the portrait stage `0 0 512 768` with smooth
 * anti-aliased SVG paths (`shape-rendering="geometricPrecision"`), calibrated
 * directly to the measured landmarks of the official chibi PNG renders:
 *   - Head center: x = 256, crown y = 96, chin y = 406
 *   - Eyes: left x = 196, right x = 316, y = 310
 *   - Ears: x = 84 & 428, y = 336
 *   - Collar: y = 414, Torso: y = 416..590, Legs/Shoes: y = 600..727
 */
import type { AvatarConfig, GlassesId, HairStyleId } from '../types';

export type OverlayId = string;

const OUTLINE = '#2A1F1D';
const SKIN = '#FCE0CB';
const SKIN_SHADE = '#F2C0A2';
const BLUSH = '#F79D8E';
const HAIR_DEFAULT = '#594740';
const NAVY = '#1E3A6E';
const NAVY_DEEP = '#13264D';
const BLUE = '#1D63DC';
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

function chibiSideBase(isFemale: boolean, hairHex: string): string {
	const hair = safeColor(hairHex);
	const hairDark = shade(hair, 0.25);
	const hairHi = tint(hair, 0.24);

	const lowerBody = isFemale
		? `
		<!-- Pleated navy skirt -->
		<path d="M188 552 L324 552 L338 624 Q256 636 174 624 Z" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M214 558 L206 626 M246 558 L244 628 M280 558 L286 626" stroke="${NAVY_DEEP}" stroke-width="3.5" stroke-linecap="round"/>
		<!-- Legs -->
		<rect x="228" y="622" width="52" height="58" rx="18" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<!-- Socks & sneakers -->
		<rect x="226" y="662" width="56" height="24" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M198 696 Q198 678 232 678 L274 678 Q292 678 292 698 L292 716 Q246 724 196 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M196 708 L292 708 L290 718 Q244 725 196 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4"/>
		`
		: `
		<!-- Khaki shorts -->
		<path d="M192 552 L320 552 L326 622 Q256 630 188 622 Z" fill="${KHAKI}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M190 606 L324 606" stroke="${KHAKI_SHADE}" stroke-width="4"/>
		<!-- Legs -->
		<rect x="226" y="618" width="56" height="62" rx="18" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<!-- Socks & sneakers -->
		<rect x="224" y="662" width="60" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M196 696 Q196 678 232 678 L278 678 Q296 678 296 698 L296 716 Q246 724 194 716 Z" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M194 708 L296 708 L294 718 Q244 725 194 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4"/>
		`;

	const ponytailSide = isFemale
		? `
		<!-- Side ponytail -->
		<path d="M350 326 Q398 338 408 398 Q382 414 358 394 Q346 410 330 392 Q324 356 340 328 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<ellipse cx="348" cy="330" rx="10" ry="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
		`
		: '';

	return `
	<g>
		${lowerBody}
		<!-- Neck & neutral torso core under outfit -->
		<rect x="230" y="388" width="52" height="44" rx="16" fill="${SKIN_SHADE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="192" y="422" width="128" height="142" rx="34" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<!-- Side arm & hand -->
		<path d="M236 458 Q228 524 234 576 Q256 594 276 574 Q282 522 276 458 Z" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<!-- Side chibi head profile facing left -->
		<path d="M132 288 C132 184 202 120 282 120 C356 120 404 188 404 280 C404 366 346 408 264 408 C186 408 144 374 140 336 C130 328 124 316 132 288 Z" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<!-- Soft cheek blush & eye -->
		<ellipse cx="184" cy="340" rx="18" ry="10" fill="${BLUSH}" opacity="0.45"/>
		<ellipse cx="164" cy="306" rx="14" ry="22" fill="#2A1A17"/>
		<circle cx="160" cy="298" r="5" fill="#FFFFFF"/>
		<path d="M148 364 Q158 370 170 364" fill="none" stroke="${OUTLINE}" stroke-width="3.5" stroke-linecap="round"/>
		<!-- Side chibi hair mass + ahoge -->
		<path d="M242 96 Q220 50 256 42 Q238 66 258 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		${ponytailSide}
		<path d="M126 266 C126 154 206 96 292 96 C374 96 424 166 424 266 C424 340 374 394 310 398 C294 352 286 300 284 252 C246 254 186 248 126 266 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<!-- Side hair lock & ear -->
		<path d="M244 240 Q218 324 238 386 Q268 354 274 284 Z" fill="${hairDark}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		<ellipse cx="294" cy="328" rx="18" ry="24" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<path d="M292 318 Q302 328 292 338" fill="none" stroke="${SKIN_SHADE}" stroke-width="3.5" stroke-linecap="round"/>
		<!-- Hair shine -->
		<path d="M186 156 Q238 134 294 148" fill="none" stroke="${hairHi}" stroke-width="10" stroke-linecap="round" opacity="0.55"/>
	</g>`;
}

function chibiBackBase(isFemale: boolean, hairHex: string): string {
	const hair = safeColor(hairHex);
	const hairDark = shade(hair, 0.25);
	const hairHi = tint(hair, 0.22);

	const lowerBody = isFemale
		? `
		<!-- Pleated navy skirt -->
		<path d="M168 552 L344 552 L364 624 Q256 638 148 624 Z" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M196 558 L186 626 M226 558 L222 628 M256 556 L256 630 M286 558 L290 628 M316 558 L326 626" stroke="${NAVY_DEEP}" stroke-width="3.5" stroke-linecap="round"/>
		<!-- Legs -->
		<rect x="194" y="622" width="44" height="62" rx="16" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="274" y="622" width="44" height="62" rx="16" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="192" y="662" width="48" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="272" y="662" width="48" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="184" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="268" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<path d="M184 708 L244 708 L242 718 L186 718 Z M268 708 L328 708 L326 718 L270 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
		`
		: `
		<!-- Khaki shorts -->
		<path d="M174 552 L338 552 L346 620 L264 620 L256 592 L248 620 L166 620 Z" fill="${KHAKI}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<!-- Legs -->
		<rect x="192" y="616" width="46" height="68" rx="16" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="274" y="616" width="46" height="68" rx="16" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="190" y="662" width="50" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="272" y="662" width="50" height="22" rx="6" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="184" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<rect x="268" y="684" width="60" height="36" rx="16" fill="#3B4252" stroke="${OUTLINE}" stroke-width="5"/>
		<path d="M184 708 L244 708 L242 718 L186 718 Z M268 708 L328 708 L326 718 L270 718 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
		`;

	const pigtails = isFemale
		? `
		<path d="M126 318 Q74 338 66 402 Q96 416 118 394 Q132 414 146 392 Q150 350 138 320 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<path d="M386 318 Q438 338 446 402 Q416 416 394 394 Q380 414 366 392 Q362 350 374 320 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<circle cx="130" cy="322" r="10" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
		<circle cx="382" cy="322" r="10" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4"/>
		`
		: '';

	return `
	<g>
		${lowerBody}
		<!-- Hands poking out below sleeves -->
		<ellipse cx="144" cy="542" rx="22" ry="18" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<ellipse cx="368" cy="542" rx="22" ry="18" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<!-- Neutral torso under back outfit -->
		<rect x="176" y="416" width="160" height="146" rx="34" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<!-- Ears -->
		<ellipse cx="96" cy="328" rx="18" ry="26" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<ellipse cx="416" cy="328" rx="18" ry="26" fill="${SKIN}" stroke="${OUTLINE}" stroke-width="5"/>
		<!-- Back hair + ahoge -->
		<path d="M248 96 Q224 48 264 42 Q246 66 266 96 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		${pigtails}
		<path d="M98 274 C98 156 168 94 256 94 C344 94 414 156 414 274 C414 352 362 406 256 406 C150 406 98 352 98 274 Z" fill="${hair}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
		<!-- Hair crown seam & subtle shine -->
		<path d="M256 140 Q254 240 256 340" fill="none" stroke="${hairDark}" stroke-width="3.5" stroke-linecap="round" opacity="0.5"/>
		<path d="M168 176 Q210 156 244 170 M274 168 Q312 156 348 178" fill="none" stroke="${hairHi}" stroke-width="9" stroke-linecap="round" opacity="0.45"/>
	</g>`;
}

function hairTop(style: HairStyleId, color: string): string {
	if (style === 'natural') return '';
	const dark = shade(color, 0.25);
	const hi = tint(color, 0.28);

	// Smooth crown cap so custom hairstyles blend seamlessly onto the chibi head
	const crown = `<path d="M92 276 C88 152 162 92 256 92 C350 92 424 152 420 276 C404 236 378 214 346 210 C316 208 282 224 256 226 C230 224 196 208 166 210 C134 214 108 236 92 276 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>`;
	const shine = `<path d="M160 156 Q204 134 244 148 M274 148 Q318 136 356 160" fill="none" stroke="${hi}" stroke-width="9" stroke-linecap="round" opacity="0.5"/>`;

	switch (style) {
		case 'spiky':
			return `
			<g>
				<path d="M244 96 Q228 42 270 38 Q250 68 268 96 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				${crown}
				<!-- Dynamic chibi spikes framing forehead -->
				<path d="M108 238 Q128 282 148 242 Q178 294 208 238 Q242 298 264 236 Q298 294 328 238 Q358 284 396 238 L384 186 Q256 172 128 186 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				${shine}
			</g>`;
		case 'side-swept':
			return `
			<g>
				${crown}
				<path d="M116 218 Q186 174 316 184 Q388 192 406 254 Q346 266 286 244 Q212 226 138 266 Q106 250 116 218 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M356 216 Q394 268 384 342 Q358 320 350 264 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4" stroke-linejoin="round"/>
				${shine}
			</g>`;
		case 'bob':
			return `
			<g>
				<!-- Side bob curtains framing cheeks -->
				<path d="M96 228 Q78 328 106 396 Q140 382 138 308 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<path d="M416 228 Q434 328 406 396 Q372 382 374 308 Z" fill="${dark}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				${crown}
				<path d="M118 228 Q186 262 256 252 Q326 262 394 228 Q376 174 256 174 Q136 174 118 228 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				${shine}
			</g>`;
		case 'ponytail':
			return `
			<g>
				${crown}
				<path d="M126 224 Q190 256 256 238 Q322 256 386 224 Q368 176 256 176 Q144 176 126 224 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<!-- Cute hair tie accent on crown -->
				<ellipse cx="322" cy="126" rx="14" ry="10" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="4"/>
				${shine}
			</g>`;
		case 'curly':
			return `
			<g>
				${crown}
				<path d="M112 226 C120 264 156 264 170 242 C188 268 226 268 248 242 C272 268 312 268 332 242 C354 264 392 262 400 226 C384 172 128 172 112 226 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
				<circle cx="102" cy="264" r="24" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5"/>
				<circle cx="410" cy="264" r="24" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5"/>
				${shine}
			</g>`;
		default:
			return '';
	}
}

function hairBack(style: HairStyleId, color: string): string {
	const dark = shade(color, 0.25);
	if (style === 'ponytail') {
		return `
		<g>
			<path d="M326 124 Q422 146 436 262 Q438 334 396 368 Q364 338 368 272 Q364 198 318 164 Z" fill="${color}" stroke="${OUTLINE}" stroke-width="5" stroke-linejoin="round"/>
			<path d="M352 178 Q396 226 392 318" fill="none" stroke="${dark}" stroke-width="8" stroke-linecap="round" opacity="0.5"/>
		</g>`;
	}
	if (style === 'curly') {
		return `
		<g>
			<circle cx="106" cy="316" r="32" fill="${dark}" stroke="${OUTLINE}" stroke-width="5"/>
			<circle cx="406" cy="316" r="32" fill="${dark}" stroke="${OUTLINE}" stroke-width="5"/>
			<circle cx="122" cy="364" r="26" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5"/>
			<circle cx="390" cy="364" r="26" fill="${color}" stroke="${OUTLINE}" stroke-width="4.5"/>
		</g>`;
	}
	return '';
}

function glassesFrame(id: GlassesId): string {
	if (id === 'slim-black') {
		return `
		<g>
			<rect x="150" y="274" width="90" height="66" rx="22" fill="#D8F0FF" fill-opacity="0.22" stroke="#1E2430" stroke-width="6"/>
			<rect x="272" y="274" width="90" height="66" rx="22" fill="#D8F0FF" fill-opacity="0.22" stroke="#1E2430" stroke-width="6"/>
			<path d="M240 302 Q256 294 272 302" fill="none" stroke="#1E2430" stroke-width="5" stroke-linecap="round"/>
			<path d="M124 294 L150 300 M362 300 L388 294" stroke="#1E2430" stroke-width="5" stroke-linecap="round"/>
			<path d="M166 290 L184 308 M288 290 L306 308" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
		</g>`;
	}
	if (id === 'retro') {
		return `
		<g>
			<circle cx="195" cy="308" r="42" fill="#FFF2D6" fill-opacity="0.24" stroke="#6E3B1E" stroke-width="8"/>
			<circle cx="317" cy="308" r="42" fill="#FFF2D6" fill-opacity="0.24" stroke="#6E3B1E" stroke-width="8"/>
			<path d="M237 304 Q256 296 275 304" fill="none" stroke="#6E3B1E" stroke-width="6" stroke-linecap="round"/>
			<path d="M126 296 L154 302 M358 302 L386 296" stroke="#6E3B1E" stroke-width="6" stroke-linecap="round"/>
			<path d="M170 286 L188 302 M292 286 L310 302" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>
		</g>`;
	}
	// gold
	return `
	<g>
		<circle cx="196" cy="308" r="40" fill="#E0F2FE" fill-opacity="0.2" stroke="${GOLD}" stroke-width="5"/>
		<circle cx="316" cy="308" r="40" fill="#E0F2FE" fill-opacity="0.2" stroke="${GOLD}" stroke-width="5"/>
		<path d="M236 304 Q256 295 276 304" fill="none" stroke="${GOLD}" stroke-width="4.5" stroke-linecap="round"/>
		<path d="M126 296 L156 302 M356 302 L386 296" stroke="${GOLD}" stroke-width="4.5" stroke-linecap="round"/>
		<path d="M172 288 L190 304 M292 288 L310 304" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.75"/>
	</g>`;
}

function accessory(id: string): string {
	if (id === 'accessory-lanyard') {
		return `
		<g>
			<!-- Lanyard ribbon draped cleanly from collar y=416 -->
			<path d="M214 416 L246 498 L266 498 L298 416" fill="none" stroke="${ORANGE}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
			<path d="M214 416 L246 498 L266 498 L298 416" fill="none" stroke="${OUTLINE}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity="0.18"/>
			<rect x="247" y="492" width="18" height="12" rx="4" fill="#94A3B8" stroke="${OUTLINE}" stroke-width="3"/>
			<!-- UNESA Student ID badge -->
			<rect x="228" y="504" width="56" height="44" rx="8" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="3.5"/>
			<rect x="228" y="504" width="56" height="14" rx="5" fill="${NAVY}"/>
			<circle cx="242" cy="530" r="6" fill="${SKY}"/>
			<line x1="254" y1="526" x2="274" y2="526" stroke="${NAVY}" stroke-width="3" stroke-linecap="round"/>
			<line x1="254" y1="534" x2="270" y2="534" stroke="#94A3B8" stroke-width="3" stroke-linecap="round"/>
		</g>`;
	}
	if (id === 'accessory-headset') {
		return `
		<g>
			<!-- Over-head band -->
			<path d="M88 308 C88 128 164 82 256 82 C348 82 424 128 424 308" fill="none" stroke="${NAVY}" stroke-width="14" stroke-linecap="round"/>
			<path d="M88 308 C88 128 164 82 256 82 C348 82 424 128 424 308" fill="none" stroke="${OUTLINE}" stroke-width="3.5" stroke-linecap="round" opacity="0.35"/>
			<!-- Left & Right cushioned earcups -->
			<rect x="64" y="294" width="32" height="72" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
			<rect x="70" y="310" width="12" height="40" rx="6" fill="${ORANGE}"/>
			<rect x="416" y="294" width="32" height="72" rx="14" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
			<rect x="430" y="310" width="12" height="40" rx="6" fill="${ORANGE}"/>
			<!-- Mic boom -->
			<path d="M84 358 Q106 392 178 390" fill="none" stroke="#1E293B" stroke-width="5.5" stroke-linecap="round"/>
			<ellipse cx="182" cy="390" rx="9" ry="6" fill="${ORANGE}" stroke="${OUTLINE}" stroke-width="3"/>
		</g>`;
	}
	// earring
	return `
	<g>
		<circle cx="88" cy="356" r="8" fill="none" stroke="${GOLD}" stroke-width="4.5"/>
		<circle cx="88" cy="370" r="6" fill="${SKY}" stroke="${OUTLINE}" stroke-width="2.5"/>
		<circle cx="86" cy="368" r="2" fill="#FFFFFF"/>
	</g>`;
}

function prop(id: string): string {
	if (id === 'prop-laptop') {
		return `
		<g>
			<!-- Open dev laptop held neatly at bottom right -->
			<rect x="330" y="472" width="144" height="92" rx="10" fill="${NAVY}" stroke="${OUTLINE}" stroke-width="4.5"/>
			<rect x="340" y="482" width="124" height="72" rx="5" fill="#1E293B"/>
			<line x1="352" y1="498" x2="404" y2="498" stroke="${SKY}" stroke-width="4" stroke-linecap="round"/>
			<line x1="352" y1="512" x2="438" y2="512" stroke="${YELLOW}" stroke-width="4" stroke-linecap="round"/>
			<line x1="352" y1="526" x2="420" y2="526" stroke="#60A5FA" stroke-width="4" stroke-linecap="round"/>
			<line x1="352" y1="540" x2="392" y2="540" stroke="${ORANGE}" stroke-width="4" stroke-linecap="round"/>
			<!-- Keyboard deck -->
			<path d="M318 564 L486 564 L496 582 Q402 588 308 582 Z" fill="#CBD5E1" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
		</g>`;
	}
	if (id === 'prop-gamepad') {
		return `
		<g>
			<!-- Cozy RPG controller held cleanly -->
			<path d="M332 512 Q352 496 402 498 Q452 496 472 512 L486 556 Q488 576 466 576 Q448 576 436 554 L368 554 Q356 576 338 576 Q316 576 318 556 Z" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5" stroke-linejoin="round"/>
			<!-- D-pad -->
			<path d="M352 518 V538 M342 528 H362" stroke="${NAVY}" stroke-width="6" stroke-linecap="round"/>
			<!-- Buttons -->
			<circle cx="446" cy="520" r="5" fill="${ORANGE}"/>
			<circle cx="458" cy="532" r="5" fill="${BLUE}"/>
			<circle cx="434" cy="532" r="5" fill="${YELLOW}"/>
			<circle cx="446" cy="544" r="5" fill="#10B981"/>
		</g>`;
	}
	// coffee
	return `
	<g>
		<!-- Warm ceramic coffee mug with rising steam -->
		<path d="M376 482 Q368 468 378 456 M398 480 Q390 464 402 450 M420 484 Q414 470 424 458" fill="none" stroke="${SKY}" stroke-width="4" stroke-linecap="round" opacity="0.8"/>
		<path d="M432 512 Q458 512 458 536 Q458 560 432 560" fill="none" stroke="${OUTLINE}" stroke-width="9" stroke-linecap="round"/>
		<path d="M432 512 Q458 512 458 536 Q458 560 432 560" fill="none" stroke="${SURFACE}" stroke-width="4.5" stroke-linecap="round"/>
		<rect x="358" y="498" width="78" height="78" rx="16" fill="${SURFACE}" stroke="${OUTLINE}" stroke-width="4.5"/>
		<rect x="360" y="524" width="74" height="24" fill="${ORANGE}" opacity="0.9"/>
		<ellipse cx="397" cy="502" rx="34" ry="8" fill="#6F4E37" stroke="${OUTLINE}" stroke-width="3"/>
	</g>`;
}

function expression(id: string): string {
	switch (id) {
		case 'expression-surprised':
			return `
			<g>
				<!-- Subtle cheek-to-eye soft mask + wide sparkling chibi eyes & O-mouth -->
				<ellipse cx="196" cy="312" rx="34" ry="30" fill="${SKIN}"/>
				<ellipse cx="316" cy="312" rx="34" ry="30" fill="${SKIN}"/>
				<ellipse cx="256" cy="370" rx="22" ry="16" fill="${SKIN}"/>
				<path d="M174 268 Q196 256 218 268 M294 268 Q316 256 338 268" fill="none" stroke="${OUTLINE}" stroke-width="4.5" stroke-linecap="round"/>
				<ellipse cx="196" cy="312" rx="22" ry="26" fill="#231815"/>
				<ellipse cx="316" cy="312" rx="22" ry="26" fill="#231815"/>
				<circle cx="188" cy="300" r="8" fill="#FFFFFF"/>
				<circle cx="308" cy="300" r="8" fill="#FFFFFF"/>
				<circle cx="204" cy="322" r="4" fill="#FFFFFF" opacity="0.8"/>
				<circle cx="324" cy="322" r="4" fill="#FFFFFF" opacity="0.8"/>
				<ellipse cx="256" cy="370" rx="11" ry="13" fill="#B94B4B" stroke="${OUTLINE}" stroke-width="3.5"/>
			</g>`;
		case 'expression-talking':
			return `
			<g>
				<ellipse cx="256" cy="370" rx="26" ry="18" fill="${SKIN}"/>
				<path d="M238 364 Q256 360 274 364 Q272 386 256 386 Q240 386 238 364 Z" fill="#C94A52" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
				<path d="M245 376 Q256 371 267 376 Q262 384 256 384 Q250 384 245 376 Z" fill="#F79DA0"/>
			</g>`;
		case 'expression-winking':
			return `
			<g>
				<ellipse cx="316" cy="314" rx="34" ry="30" fill="${SKIN}"/>
				<ellipse cx="256" cy="370" rx="22" ry="14" fill="${SKIN}"/>
				<!-- Playful wink arc on right eye -->
				<path d="M292 318 Q316 298 340 318" fill="none" stroke="${OUTLINE}" stroke-width="5.5" stroke-linecap="round"/>
				<!-- Happy cat smile -->
				<path d="M242 368 Q249 376 256 369 Q263 376 270 368" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
			</g>`;
		case 'expression-focused':
			return `
			<g>
				<ellipse cx="196" cy="272" rx="30" ry="12" fill="${SKIN}"/>
				<ellipse cx="316" cy="272" rx="30" ry="12" fill="${SKIN}"/>
				<ellipse cx="256" cy="370" rx="22" ry="12" fill="${SKIN}"/>
				<!-- Determined eyebrows + confident smirk -->
				<path d="M174 268 L220 280 M338 268 L292 280" fill="none" stroke="${OUTLINE}" stroke-width="5" stroke-linecap="round"/>
				<path d="M244 370 Q258 374 270 365" fill="none" stroke="${OUTLINE}" stroke-width="3.8" stroke-linecap="round"/>
			</g>`;
		default:
			return '';
	}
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
	const hairColor = safeColor(config.hairColor);

	if (normalized === 'base-male-side' || normalized === 'base-male-front' || normalized === 'base-male-three-quarter') {
		return chibiSideBase(false, hairColor);
	}
	if (normalized === 'base-male-back') return chibiBackBase(false, hairColor);
	if (normalized === 'base-female-side') return chibiSideBase(true, hairColor);
	if (normalized === 'base-female-back') return chibiBackBase(true, hairColor);

	if (normalized === 'vfx-particles') {
		return `<circle cx="252" cy="468" r="4" fill="${YELLOW}"/><circle cx="272" cy="442" r="3" fill="${SKY}"/><circle cx="234" cy="432" r="3" fill="${ORANGE}"/>`;
	}

	const hairStyle = HAIR_STYLES[normalized];
	if (hairStyle) return hairTop(hairStyle, hairColor);
	if (normalized === 'hair-ponytail-back') return hairBack('ponytail', hairColor);
	if (normalized === 'hair-curly-back') return hairBack('curly', hairColor);

	if (normalized === 'glasses-none') return '';
	if (normalized.startsWith('glasses-')) {
		return glassesFrame(normalized.replace('glasses-', '') as GlassesId);
	}
	if (normalized.startsWith('accessory-')) return accessory(normalized);
	if (normalized.startsWith('prop-')) return prop(normalized);
	if (normalized.startsWith('expression-')) return expression(normalized);

	return '';
}

/** Full smooth vector SVG overlay for `id`, transparent outside drawn paths. */
export function overlaySvg(id: OverlayId, config: AvatarConfig): string {
	const inner = renderOverlay(id, config);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 768" width="512" height="768" shape-rendering="geometricPrecision">${inner}</svg>`;
}

const CACHE_LIMIT = 180;
const dataUrlCache = new Map<string, string>();

/** Same SVG source as `overlaySvg`, encoded for `<img>` and canvas export. */
export function overlayDataUrl(id: OverlayId, config: AvatarConfig): string {
	const key = `${id}|${config.hairColor}`;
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
