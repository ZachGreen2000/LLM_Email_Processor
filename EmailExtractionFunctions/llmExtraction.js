import OpenAI from "openai";

// this function takes the page text and URL, constructs a prompt to extract structured information, calls the OpenAI API, and returns the parsed JSON result
const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

export async function extractUpdateFromPage(pageText, url) {

  const prompt = `
You analyse UK government webpages and PDF's that have been downloaded and extracted from web pages.

First determine if the page is relevant to UK education policy
(schools, teachers, curriculum, Ofsted, attendance, safeguarding).

If it is NOT relevant, return:

{
 "relevant": false
}

If it IS relevant, return:

{
 "relevant": true,
 "title": string,
 "organisation": string,
 "policy_area": string,
 "summary": string,
 "key_changes": string,
 "url": string
}

Page URL:
${url}

Page content:
${pageText}
`;

  const completion = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "user", content: prompt }
    ],
    temperature: 0
  });

  return JSON.parse(completion.choices[0].message.content);
}