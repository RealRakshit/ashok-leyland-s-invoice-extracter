groq key-rakshithinduja@gmail.com(LLM)
mongodb-rakshithindujapics3@gmail.com simply connected normally
ollama-qwen downloaded ollama and pulled qwen model in terminal(LLM)
npm run dev for both client and server
ocr-teseract
pdf extract-Multer

flow

pdf->pdf extractor->raw data->local LLM for no rate limit/OCR->structured JSON->MongoDB save
challenge->how to extract numeric data using very low params- logic->spaced pdf extraction, extracting gstin,dates,percentages and easier quantity for prices and rates extract highest one and backtrack from there also if there is a rate followed by -ve number then select second largest as we dont want to select amount before discount as total invoice value after tax (extraction->LLM local one so no rate limiting 7b params(less but we made it efficient), NUMERIC values backend logic by backtracking and comparing the prices to various gst slabs)

now the backtracked values of cgst and sgst amount might be a little off because of different rounding off by our backend and vendor so what we do is we make a .2 rupee safety window we calculate value from backend and check in pdf raw text if there is a value similar to calculated value within 0.2 differnece and if exist then we use that 