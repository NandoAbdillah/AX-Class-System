const DIGIT_WORDS = [
	'nol',
	'satu',
	'dua',
	'tiga',
	'empat',
	'lima',
	'enam',
	'tujuh',
	'delapan',
	'sembilan'
] as const;

function twoDigitToIndonesian(segment: string): string {
	if (segment.length === 2 && segment.startsWith('0')) {
		const second = Number(segment[1]);
		return `nol ${DIGIT_WORDS[second] ?? segment[1]}`;
	}

	const value = Number(segment);
	if (!Number.isInteger(value) || value < 0 || value > 99) {
		return segment;
	}
	if (value < 10) {
		return DIGIT_WORDS[value];
	}
	if (value === 10) return 'sepuluh';
	if (value === 11) return 'sebelas';
	if (value < 20) return `${DIGIT_WORDS[value - 10]} belas`;

	const tens = Math.floor(value / 10);
	const ones = value % 10;
	return ones === 0 ? `${DIGIT_WORDS[tens]} puluh` : `${DIGIT_WORDS[tens]} puluh ${DIGIT_WORDS[ones]}`;
}

function roomSegmentToIndonesian(segment: string): string {
	if (segment.length === 3) {
		if (segment.startsWith('0')) {
			return `nol ${twoDigitToIndonesian(segment.slice(1))}`;
		}
		const value = Number(segment);
		if (Number.isInteger(value) && value >= 100 && value <= 999) {
			const hundreds = Math.floor(value / 100);
			const remainder = value % 100;
			const hundredWord = hundreds === 1 ? 'seratus' : `${DIGIT_WORDS[hundreds]} ratus`;
			return remainder === 0 ? hundredWord : `${hundredWord} ${twoDigitToIndonesian(String(remainder))}`;
		}
	}
	return twoDigitToIndonesian(segment);
}

export function normalizeIndonesianForSpeech(input: string): string {
	if (!input) return '';

	let text = input
		// Preserve link labels while dropping URLs before stripping markdown tokens.
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/[*`#]+/g, '')
		.replace(/\s*\u2014\s*/g, ', ')
		// Strip trailing ",00" and thousand-separator dots so espeak-ng reads full currency amounts.
		.replace(/\bRp\.?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,00)?\b/gi, (_, amount: string) => {
			return `${amount.replace(/\./g, '')} rupiah`;
		})
		// Expand structured room codes like A10.01.19, A10.04.020, and A10.03.05-06.
		.replace(
			/\b([A-Za-z]+)(\d+)\.(\d{2,3})\.(\d{2,3})(?:\s*[-\u2013]\s*(\d{2,3}))?\b/g,
			(_, prefix: string, building: string, floor: string, room: string, rangeEnd?: string) => {
				const base = `${prefix.toUpperCase()} ${building}, ${roomSegmentToIndonesian(floor)}, ${roomSegmentToIndonesian(room)}`;
				return rangeEnd ? `${base} sampai ${roomSegmentToIndonesian(rangeEnd)}` : base;
			}
		)
		.replace(/\b([A-Za-z])(\d{1,2})\b/g, (_, letter: string, num: string) => `${letter} ${num}`)
		.replace(/\bLt\.(?:\s*)|\bLt\s+/gi, 'Lantai ')
		.replace(/\bmhs\b/gi, 'mahasiswa')
		.replace(/\bTU\b/g, 'Tata Usaha')
		.replace(/\bTI\b/g, 'Teknik Informatika')
		.replace(/\bQR\b/g, 'Q R')
		.replace(/\s+/g, ' ')
		.trim();

	text = text.replace(/\s+([,.;!?])/g, '$1');
	return text;
}
