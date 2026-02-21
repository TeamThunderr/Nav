# TRAVAULT AI Architecture Design: Local Llama 3 Migration

This document outlines the architectural rewrite of TRAVAULT’s AI layer, transitioning from cloud-dependent Gemini/OpenAI models to a locally hosted Llama 3 model provided by Ollama.

## 1️⃣ Updated AI Layer Design

The AI layer is now fully decoupled from external cloud providers. The `intentAgent` acts as a proxy between the application logic and the local inference engine.

- **Inference Engine**: Ollama (Local)
- **Model**: Llama3 (8B or 70B depending on hardware)
- **Interface**: HTTP REST API (`/api/generate`)
- **JSON Enforcement**: Native JSON mode provided by Ollama.

## 2️⃣ Data Flow Diagram

```mermaid
graph TD
    A[User Voice/Text] --> B[Frontend]
    B --> C[Express API Server]
    C --> D[Intent Controller]
    D --> E[intentAgent.js]
    E --> F[Ollama HTTP API]
    F --> G[Llama 3 Model]
    G -- JSON Response --> F
    F -- Raw JSON --> E
    E -- Merged Intent + Confidence --> D
    D -- Structured Response --> C
    C -- Final Itinerary Plan --> B
```

## 3️⃣ Updated intentAgent Responsibilities

- **Prompt Construction**: Dynamically builds the instruction set, today's date, and context (including previous intent).
- **Communication**: Manages the HTTP POST request to `http://localhost:11434/api/generate`.
- **Parsing & Merging**: Validates the JSON response and merges it with previous state for session persistence.
- **Validation**: Cross-references AI-suggested spots against the `india_tourism_master_registry.json`.
- **Confidence Scoring**: Computes a heuristic confidence score based on field fulfillment.
- **Error Handling**: Switches to `fallbackParse` in case of Ollama unavailability or malformed LLM response.

## 4️⃣ Model Hosting Architecture

- **Host**: Local developer machine or on-premise server.
- **Layer**: Ollama serves as the abstraction layer, handling model loading, quantization, and concurrent requests.
- **Connectivity**: Localhost-only by default, ensuring data privacy and zero latency from external hops.

## 5️⃣ Deployment Requirements

- **Software**: 
    - [Ollama](https://ollama.com/) installed and running.
    - Llama 3 model pulled (`ollama pull llama3`).
- **Hardware (Recommended)**:
    - 16GB+ RAM.
    - Apple Silicon (M1/M2/M3) or NVIDIA GPU (8GB+ VRAM) for real-time performance.
- **Configuration**:
    - `.env` file updated with `OLLAMA_URL` and `OLLAMA_MODEL`.

## 6️⃣ Error Handling Strategy

- **Retry Logic**: None (to prevent blocking).
- **Fallback Mechanism**: If Ollama fails, the system uses a deterministic `fallbackParse` which preserves the `previousIntent` and adds a generic AI comment.
- **Validation Fallback**: LLM outputs are treated as "suggestions" and must pass through `validateSpots` before reaching the itinerary engine.

## 7️⃣ Performance Considerations

- **Latency**: Local inference significantly reduces round-trip time compared to cloud APIs (0ms network hop).
- **Quantization**: Using 4-bit quantization (default in Ollama) ensures Llama 3 runs efficiently on consumer hardware without significant logic loss.
- **Streaming**: Set to `stream: false` to simplify JSON parsing, though streaming intent construction is a future optimization path.

## 8️⃣ Scalability Strategy

- **Model Swaps**: The `MODEL_NAME` config allows immediate upgrade to Llama 4 or larger Llama 3 variants (70B) without code changes.
- **Load Balancing**: Multiple Ollama instances can be served behind a local proxy if concurrent user load increases.
- **Compute Offloading**: For production, Ollama can be hosted on a local GPU cluster while maintaining the same API interface.

## 9️⃣ Advantages of Local Model

- **Privacy**: No user travel data leaves the local environment.
- **Cost**: Zero inference costs (no per-token billing).
- **Availability**: 100% offline capability (critical for travel apps in low-connectivity areas).
- **Deterministic Prompting**: Total control over the system prompt without hidden model updates from cloud providers.

## 🔟 Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| **Hardware Constraints** | Use quantized models (4-bit) to reduce RAM requirements. |
| **Model Hallucination** | Robust `validateSpots` logic cross-references external registries. |
| **Setup Overhead** | Automate `ollama pull` via deployment scripts. |
| **Inferior Reasoning** | Use Llama 3 70B if hardware allows, or fine-tune specific Llama 3 variants for travel. |
