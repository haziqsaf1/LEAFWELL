# SDT2143 Artificial Intelligence in Modern Computing — Final Assignment Documentation

**Project Title:** Leafwell — Plant Health, Made Clearer  
**Student Name:** Adam Fahmi Bin Shari *(update/verify if needed)*  
**Course:** SDT2143 Artificial Intelligence in Modern Computing  

---

## 1. Project Proposal (10 marks)

### 1.1 Problem Statement & Justification
Home gardeners and indoor plant owners frequently notice leaf symptoms such as spots, yellowing, curling, webbing, or wilting, yet struggle to identify the cause early. Misidentifying a plant issue often leads to ineffective care or unnecessary use of harsh chemical treatments—for example, overwatering a plant suffering from root stress or applying fungicide to pest damage. Existing agricultural tools are often overly technical, require paid subscriptions, or fail to explain *why* a condition is suspected and what gentle, low-risk next steps a user should take.

**Leafwell** addresses this gap by combining visual leaf assessment with an interactive plant-care assistant in a calm, accessible web application. Rather than acting as an opaque black-box labeler, Leafwell presents class likelihoods transparently, explains visible leaf cues in plain language, offers safe next steps, and lets users ask follow-up questions tailored to their specific plant and check result.

### 1.2 Proposed AI Tools & Architecture
Leafwell integrates server-side multimodal generative AI with client-side human-in-the-loop personalization:

1. **Google Gemini (`gemini-4-hydrogen`) via `@google/genai` SDK (Server-Side)**
   - **Multimodal Vision Analysis (`POST /api/analyze`)**: Inspects an uploaded or camera-captured leaf image and returns structured JSON (`responseSchema`) containing:
     - Leaf verification (`isLeafPhoto`) to prevent misleading diagnoses on non-plant images.
     - Plant type estimate (`plantTypeGuess`) and plain-language visual observations (`visualObservations`).
     - Relative likelihood scores normalized across four core health classes: **Healthy**, **Fungal Infected**, **Pest Damage**, and **Withered**.
     - Three practical, low-risk care steps (`careSteps`) tailored to what is visible on the leaf.
   - **Contextual Conversational AI (`POST /api/chat`)**: Uses a carefully scoped `systemInstruction` injected with the current check's diagnosis, confidence, visual observations, alternative scores, and care steps so users can ask follow-up questions about watering, pruning, lighting, or isolation.

2. **Client-Side Local Personalization (`IndexedDB` + Similarity Blending)**
   - Users can correct a prediction directly in the browser under *"Was this result wrong?"*.
   - Each correction stores a compressed JPEG thumbnail (`320px` max) and the 4-class probability vector in browser `IndexedDB` (`leafwell-corrections`).
   - Subsequent checks compare their probability vector against saved corrections using Euclidean distance (`threshold = 0.18`), quadratic similarity weighting, and exponential recency decay (`0.98`) to personalize results locally without server retraining.

### 1.3 Innovative Idea Summary
- **Dual-Stage Explainable Workflow**: Combines structured visual classification with conversational follow-up grounded in the exact visual findings.
- **Safety-First Guardrails**: Explicitly frames outputs as visual estimates, flags low-confidence checks (`< 60%`) and non-leaf photos, and avoids prescribing harsh chemical pesticides.
- **Zero-Retraining Browser Personalization**: Allows users to teach the app from edge cases in their own plant collection privately on their device.

---

## 2. System Architecture & Deliverables Overview

| Layer | Technology | Responsibility |
|---|---|---|
| **Frontend UI** | React 19, TypeScript, Tailwind CSS v4, Vite | Drag-and-drop & mobile camera upload (`LeafUploader`), confidence breakdown & local corrections (`DiagnosisResults`), multi-turn Q&A (`PlantChat`) |
| **Backend API** | Node.js, Express (`server.ts`) | Securely holds `GEMINI_API_KEY`, validates payloads, normalizes scores, retries transient errors (`withRetry`), serves Vite/static app |
| **AI Engine** | `@google/genai` (`gemini-4-hydrogen`) | Structured multimodal image analysis (`Type.OBJECT` schema) & context-aware plant-care chat |
| **Local Storage** | Browser `IndexedDB` (`leafwell-corrections`) | Stores user corrections locally and applies similarity-weighted probability adjustments |

---

## 3. Reflection Report (10 marks)

### 3.1 Evolution of AI Tool Selection
During development, the project evolved from an earlier static prototype combining a client-side TensorFlow.js / Teachable Machine MobileNet model (`model.json` / `metadata.json` for 4 leaf classes) and a separate Python chat script (`server.py`) into a unified full-stack Node.js/Express application powered by the official `@google/genai` TypeScript SDK (`gemini-4-hydrogen`).

Moving visual assessment to Gemini Vision solved two real limitations:
1. **Richer Visual Reasoning**: A traditional 4-class classifier outputs only class probabilities and fails silently or overconfidently on blurry or non-leaf photos. Using Gemini with `responseSchema` preserved Leafwell's 4-class probability structure while adding `isLeafPhoto` detection, plant identification guesses, specific visual observations, and leaf-specific care steps.
2. **Unified Full-Stack Deployment**: Consolidating image analysis and chat into a single Express + Vite server simplified deployment on port 3000 and kept `GEMINI_API_KEY` strictly on the server.

### 3.2 Technical Challenges & Solutions
- **Proxy Error Interception (`502`/`503` HTML Responses)**: In initial testing behind the reverse proxy, returning HTTP `502` or `503` on upstream AI errors caused the proxy to replace JSON error payloads with an HTML warmup page, resulting in *"Could not reach the Gemini chat server"* errors in the UI. This was resolved by mapping API errors to `400`, `429`, and `500` JSON responses, adding `/api/*` JSON error-handling middleware, implementing exponential-backoff retries (`withRetry`) on the server, and adding transient warmup retry handling on the frontend.
- **Image Payload Sizing**: High-resolution smartphone camera photos can exceed server request limits and add latency. Implementing client-side canvas resizing (`maxDim = 1024px`) before base64 encoding kept uploads fast and lightweight without sacrificing leaf detail.
- **Controlling AI Output Consistency**: Using `responseSchema` with strict `Type.OBJECT` and `Type.NUMBER` fields plus server-side probability normalization ensured Gemini's visual predictions always summed to `100%` and rendered cleanly in the confidence meter.

### 3.3 Learning Outcomes
- Learned how to combine **structured multimodal generation** (`responseMimeType: "application/json"` + `responseSchema`) with **contextual multi-turn chat** (`systemInstruction` grounded in prior inference results).
- Learned practical production resilience patterns for LLM-backed apps: input/schema validation, server-side key isolation, proxy-safe HTTP status codes, and exponential-backoff retries.
- Gained insight into human-centered AI design: uncertainty communication (`< 60%` warnings), non-chemical safety guardrails, and lightweight local personalization via `IndexedDB`.

---

## 4. Visuals & Screenshots Checklist (Documentation Quality — 10 marks)

Before converting this report to PDF/Word for submission, insert **4 screenshots** of your running app in the sections below:

1. **Screenshot 1 — Home & Upload Workspace**: Show the clean Leafwell header, hero section, and drag-and-drop / camera upload card.
2. **Screenshot 2 — Leaf Analysis Result**: Upload a plant leaf photo, click **Check my plant**, and capture the top diagnosis, visual observation, confidence percentage bar, class breakdown, and gentle next steps.
3. **Screenshot 3 — Local Correction Learning**: Select a class under *"Was this result wrong?"* and click **Save correction** to show the saved local example summary.
4. **Screenshot 4 — Gemini Plant-Care Chat**: Ask a follow-up question (e.g., *"How should I adjust watering?"*) in **Ask about your plant** and capture Gemini's context-aware reply.

---

## 5. Individual Presentation & Q&A Guide (30 marks)

### 5.1 Live Demo Script (3–5 Minutes)
1. **Introduce the Problem (30s)**: Explain how home gardeners often guess wrong when diagnosing leaf issues, leading to overwatering or unnecessary chemical treatments.
2. **Demonstrate Leaf Analysis (1m)**: Upload or drop a leaf photo and click **Check my plant**. Point out the 4-class probability distribution, Gemini's visual observation, and the tailored care steps.
3. **Demonstrate Safety & Personalization (45s)**: Show the low-confidence/non-leaf safeguards and demonstrate saving a local correction to `IndexedDB`.
4. **Demonstrate Contextual Gemini Chat (1m)**: Ask a follow-up question in **Ask about your plant** and highlight how Gemini references the visual findings without prescribing harsh chemicals.
5. **Summarize Architecture (30s)**: Briefly explain the React + Express + `@google/genai` (`gemini-4-hydrogen`) stack.

### 5.2 Likely Q&A Talking Points
- **Why use Gemini Vision with `responseSchema` instead of free-form text?**  
  Structured JSON guarantees consistent class scores for UI meters and enables hybrid blending with the user's saved `IndexedDB` corrections.
- **How does local correction learning work without retraining Gemini?**  
  Each saved correction stores the 4-class confidence vector in `IndexedDB`. On future checks, `applyCorrections()` computes Euclidean distance against stored vectors (`threshold = 0.18`), weights nearby matches quadratically with recency decay (`0.98`), and blends the predicted probabilities locally.
- **Why run `@google/genai` on the Express server instead of in the browser?**  
  Running on the server protects `GEMINI_API_KEY`, enforces payload size/MIME validation, applies retry logic (`withRetry`), and maintains consistent system instructions.
