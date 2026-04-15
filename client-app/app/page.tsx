// ===== דף הבית — מסלול טיולים אפקה 2026 =====
export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-blue-50 gap-6 p-8">
      <h1 className="text-4xl font-bold text-blue-700 text-center">
        מסלול טיולים אפקה 2026
      </h1>
      <p className="text-gray-500 text-center max-w-sm">
        תכנן את הטיול שלך בעזרת AI — טרק או אופניים, בכל מקום בעולם.
      </p>

      {/* כפתורי ניווט ראשיים */}
      <div className="flex flex-col gap-3 w-full max-w-xs">
        <a
          href="/login"
          className="bg-blue-600 text-white text-center py-3 rounded-xl hover:bg-blue-700 font-medium"
        >
          כניסה
        </a>
        <a
          href="/register"
          className="border border-blue-600 text-blue-600 text-center py-3 rounded-xl hover:bg-blue-50 font-medium"
        >
          הרשמה
        </a>
        <a
          href="/plan"
          className="bg-green-600 text-white text-center py-3 rounded-xl hover:bg-green-700 font-medium"
        >
          תכנן מסלול (נסיון ללא כניסה)
        </a>
      </div>
    </main>
  );
}
