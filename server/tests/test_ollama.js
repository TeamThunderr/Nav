/**
 * Test script for verifying Local Ollama (Llama 3) Integration.
 * Run this to ensure the server can communicate with Ollama and parse intents.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const { parseIntent } = require('../agents/intentAgent');

async function testOllama() {
    console.log('--- TRAVAULT LOCAL AI TEST ---');
    console.log(`URL: ${process.env.OLLAMA_URL}`);
    console.log(`Model: ${process.env.OLLAMA_MODEL}`);

    const testTranscript = "I want to go to Ooty for a 2 day trip next weekend with my family. I like nature and hate crowded places.";

    console.log(`\nTranscript: "${testTranscript}"`);
    console.log('Sending to Ollama (waiting for response)...');

    try {
        const result = await parseIntent(testTranscript);
        console.log('\n✅ Parsed Intent:');
        console.log(JSON.stringify(result, null, 2));

        if (result.city === 'Ooty') {
            console.log('\n✨ Integration Success: City correctly identified as Ooty.');
        } else {
            console.log('\n⚠️ Integration Partial: City not correctly identified. Check model reasoning.');
        }

        if (result.confidence > 0) {
            console.log(`✨ Confidence Score: ${result.confidence}`);
        }

    } catch (err) {
        console.error('\n❌ Integration Failed:', err.message);
        console.log('Check if Ollama is running and Llama 3 is pulled.');
    }
}

testOllama();
