const { smtp } = require("./smtp");

async function sendPasswordReset(user, link) {
  return smtp.send({ to: user.email, subject: "Reset your password", body: link });
}

module.exports = { sendPasswordReset };
