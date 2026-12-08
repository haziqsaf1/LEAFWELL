# LeafWell 🌿

**AI plant-health guidance for home gardeners**

LeafWell is an accessible, browser-based AI prototype designed to help beginner gardeners and urban farmers perform quick initial plant-health checks from a single leaf photo. By combining a custom **Google Teachable Machine** image classifier with **Google Gemini**, LeafWell identifies common leaf conditions and translates scan results into gentle, organic care steps and interactive follow-up guidance.

---

## Why LeafWell?

Beginner gardeners and urban farmers often lack specialized plant science expertise, making it hard to identify leaf symptoms such as spots, holes, yellowing, or wilting. Delayed or improper care frequently leads to:

- **Plant Loss:** Misdiagnosed issues reduce yield or kill plants.
- **Wasted Money:** Purchasing ineffective pesticides or fungicides.
- **Environmental Harm:** Unnecessary chemical treatments damage beneficial insects and ecosystems.

---

## Key Features

- **Non-Leaf Photo Check:** Automatically verifies whether an uploaded photo actually shows a leaf before running a health assessment.
- **Four-Condition Leaf Classification:** Detects **Healthy**, **Fungal-Spotted**, **Pest-Damaged**, or **Withered** leaves and explains what visual symptoms were noticed.
- **Cautious Confidence Handling:** Clearly flags low-confidence results as an initial estimate rather than a definitive diagnosis.
- **Gentle, Organic Care Steps:** Recommends safe, low-risk actions (such as improving airflow, avoiding overhead watering, and pruning affected leaves) instead of harsh chemicals.
- **Result-Aware Follow-Up Chat:** Uses Gemini Vision and Chat so users can ask follow-up questions tailored to their leaf scan.
- **Zero-Install Browser Access:** Runs directly in the browser without needing a mobile app installation.

---

## AI Tools & Tech Stack

- **Google Teachable Machine:** Fast, no-code image classifier trained to detect healthy, fungal-spotted, pest-damaged, and withered leaves (`public/model/`).
- **Gemini Vision & Chat:** Inspects leaf images, turns classification outputs into clear care guidance, and answers follow-up questions.
- **Google AI Studio:** Used to build, test, and prototype the generative AI workflow.
- **React + TypeScript + Vite:** Simplified, user-friendly browser interface (`src/`).
- **Bun:** Local runtime and backend API server (`server.ts`).

---

## Local Installation & Setup

Follow these steps to run LeafWell on your local machine:

### 1. Prerequisites
- **[Bun](https://bun.sh/)** (JavaScript/TypeScript runtime)
  - **Windows (PowerShell):**
    ```powershell
    powershell -c "irm bun.sh/install.ps1 | iex"
    ```
  - **macOS / Linux:**
    ```bash
    curl -fsSL [https://bun.com/install](https://bun.com/install) | bash
    ```
  *(Restart your terminal or editor after installing so `bun` is recognized.)*
- **[Git](https://git-scm.com/)** installed to clone the repository.
- A free **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/api-keys).

### 2. Clone the Repository
Open your terminal and clone the project to your local machine:
```bash
git clone https://github.com/haziqsaf1/LEAFWELL.git
cd LEAFWELL
