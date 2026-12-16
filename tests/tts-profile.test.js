import test from 'node:test';
import assert from 'node:assert/strict';
import { selectNeuralVoiceProfile } from '../src/lib/server/ttsProfile.js';

test('selectNeuralVoiceProfile returns expressive Indonesian female and male neural voices', () => {
	const femaleCheerful = selectNeuralVoiceProfile('female', 'cheerful');
	assert.equal(femaleCheerful.voice, 'id-ID-GadisNeural');
	assert.equal(femaleCheerful.pitch, '+13Hz');
	assert.equal(femaleCheerful.rate, '+6%');

	const femaleExcited = selectNeuralVoiceProfile('female', 'excited');
	assert.equal(femaleExcited.voice, 'id-ID-GadisNeural');
	assert.equal(femaleExcited.pitch, '+16Hz');

	const maleDefault = selectNeuralVoiceProfile('male', 'cheerful');
	assert.equal(maleDefault.voice, 'id-ID-ArdiNeural');
	assert.equal(maleDefault.pitch, '+6Hz');

	const maleCalm = selectNeuralVoiceProfile('male', 'calm');
	assert.equal(maleCalm.voice, 'id-ID-ArdiNeural');
	assert.equal(maleCalm.pitch, '+2Hz');
});
