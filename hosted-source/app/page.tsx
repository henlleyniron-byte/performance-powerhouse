type HomeProps = {
  searchParams: Promise<{ share?: string | string[] }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const shared = [params.share].flat().includes("1");
  const source = shared ? "/index.html?share=1" : "/index.html";

  return (
    <main className="app-frame">
      <iframe
        className="command-centre"
        src={source}
        title="A/L Performance Powerhouse V28 with Study Execution Studio and Practical Mastery V5"
      />
    </main>
  );
}
