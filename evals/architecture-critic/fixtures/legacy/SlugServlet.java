package com.example.slug;

import java.io.IOException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

public class SlugServlet extends HttpServlet {
  @Override
  protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    String title = req.getParameter("title");
    if (title == null || title.trim().isEmpty()) {
      resp.sendError(400, "title is required");
      return;
    }
    String slug = title.trim().toLowerCase().replaceAll("[^a-z0-9]+", "-");
    resp.setContentType("text/plain");
    resp.getWriter().write(slug);
  }
}
