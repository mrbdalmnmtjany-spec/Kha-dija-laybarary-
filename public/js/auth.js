
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");

const message = document.getElementById("auth-message");

function showMessage(text, success = false) {
  message.textContent = text;
  message.style.color = success ? "green" : "red";
}

loginTab.addEventListener("click", () => {
  loginForm.hidden = false;
  registerForm.hidden = true;

  loginTab.classList.add("active");
  registerTab.classList.remove("active");

  showMessage("");
});

registerTab.addEventListener("click", () => {
  loginForm.hidden = true;
  registerForm.hidden = false;

  registerTab.classList.add("active");
  loginTab.classList.remove("active");

  showMessage("");
});

// إنشاء حساب
registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const username = document
    .getElementById("register-username").value;

  const password = document
    .getElementById("register-password").value;

  try {
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message);
    }

    showMessage("تم إنشاء الحساب بنجاح. يمكنك تسجيل الدخول الآن.", true);

    registerForm.reset();
    loginTab.click();

    document.getElementById("login-username").value = username;

  } catch (error) {
    showMessage(error.message || "تعذر إنشاء الحساب");
  }
});

// تسجيل الدخول
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const username = document
    .getElementById("login-username").value;

  const password = document
    .getElementById("login-password").value;

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message);
    }

    showMessage("تم تسجيل الدخول بنجاح", true);

    if (data.account.role === "admin") {
      window.location.href = "/admin.html";
    } else {
      window.location.href = "/index.html";
    }

  } catch (error) {
    showMessage(error.message || "تعذر تسجيل الدخول");
  }
});

