/**
 * Neural voice profile selector for Indonesian Edge TTS (`id-ID-GadisNeural` / `id-ID-ArdiNeural`).
 * @param {'female' | 'male'} [gender]
 * @param {'cheerful' | 'calm' | 'excited'} [mood]
 */
export function selectNeuralVoiceProfile(gender = 'female', mood = 'cheerful') {
	if (gender === 'male') {
		if (mood === 'excited') {
			return { voice: 'id-ID-ArdiNeural', pitch: '+9Hz', rate: '+7%' };
		}
		if (mood === 'calm') {
			return { voice: 'id-ID-ArdiNeural', pitch: '+2Hz', rate: '+2%' };
		}
		return { voice: 'id-ID-ArdiNeural', pitch: '+6Hz', rate: '+5%' };
	}

	if (mood === 'excited') {
		return { voice: 'id-ID-GadisNeural', pitch: '+16Hz', rate: '+8%' };
	}
	if (mood === 'calm') {
		return { voice: 'id-ID-GadisNeural', pitch: '+8Hz', rate: '+4%' };
	}
	return { voice: 'id-ID-GadisNeural', pitch: '+13Hz', rate: '+6%' };
}
