# gsoc-ka-raaz


heeeellooooooo, although ye public hai but ik ki abhi koi active nahi rehne vala github pe, cuz gsoc ka craze toh feb ya march se shuru hoga so i 'll use this repo to gain more commits....

yuppp, there was a spelling mistale too, also i got an idea aise toh mai ek personal diary bhi bana sakti hun!!!!

woahhhh, wooowwww, what an idea!! seriously yaar


it would be good, uss repo ko fir private kar dungi, and log sochenge ki kahan se commits aa rahe hai roz roz, hehehe 

but honestly, and seriously ye maine isliye nahi banai, iss repo ka main objective hai ki i can make an issue tracker gsoc ke liye 

but wouldnt it be unethical? patani, but try karke dekhte hai agar ban gaya toh ban gaya, aur nahi bana toh kya, commits toh mil gaye 

yahan pe na edit option ke saath ek emoji option bhi hona chahiye, vo thoda aur acha hota
anyways, getting back on trackkkk


lo bhai, ab ye agent aa gaya beech mei, isne apna kaam shuru kar diyaaaaaa



## Issue Finder

Issue Finder scans a GitHub repository for potential bugs, security problems,
and code-quality issues, then compares findings with all existing (open and
closed) repository issues. The app uses the Next.js App Router, TypeScript,
Tailwind CSS, the GitHub REST API, and Gemini.

### Run locally

1. Copy `.env.example` to `.env.local`.
2. Set `GITHUB_TOKEN` to a GitHub token that can read the repository and
   `GEMINI_API_KEY` to a Gemini API key. `GEMINI_MODEL` is optional and
   defaults to `gemini-2.5-flash-lite`.
3. Install dependencies with `npm install`.
4. Start the development server with `npm run dev`, then open
   `http://localhost:3000`.

To verify that the configured generation and embedding models are listed for
the API key, run `npm run check:gemini-models`.

The scan endpoint streams progress using server-sent events. It excludes
binary files, common lockfiles, generated directories, and files over 100 KB.
Results are kept in the current browser session and are not persisted by the
server. Review AI-generated findings before acting on them.
