package com.authapp.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional // undoes each test's changes
class SessionTests {

	@Autowired
	MockMvc mvc;

	@Test
	void newLoginEndsTheOneItReplaces() throws Exception {
		Cookie ann = cookieFrom(send("register", "ann"));
		Cookie bob = cookieFrom(send("register", "bob").cookie(ann)); // same browser

		mvc.perform(post("/api/refresh").cookie(ann)).andExpect(status().isUnauthorized());

		Cookie annAgain = cookieFrom(send("login", "ann").cookie(bob));
		mvc.perform(post("/api/refresh").cookie(bob)).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/refresh").cookie(annAgain)).andExpect(status().isOk());
	}

	private MockHttpServletRequestBuilder send(String action, String username) {
		return post("/api/" + action).contentType(MediaType.APPLICATION_JSON)
			.content("{\"username\":\"" + username + "\",\"password\":\"secret\"}");
	}

	private Cookie cookieFrom(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andExpect(status().is2xxSuccessful()).andReturn().getResponse().getCookie("refresh_token");
	}

}
