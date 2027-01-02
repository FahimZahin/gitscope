package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.RepositoryLanguageComposition;
import com.fahimzahin.gitscope.service.GitHubRepositoryLanguageService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/repositories")
public class GitHubRepositoryLanguageController {
    private final GitHubRepositoryLanguageService service;

    public GitHubRepositoryLanguageController(GitHubRepositoryLanguageService service) {
        this.service = service;
    }

    @GetMapping("/{owner}/{repository}/languages")
    public RepositoryLanguageComposition languages(@PathVariable("owner") String owner, @PathVariable("repository") String repository) {
        return service.getLanguages(owner, repository);
    }
}
